import type {Provider} from "./readiness";
import {models,available} from "./readiness";
import {tr} from "./lang";
type Directory={waitForReady:(options:{timeoutMs:number})=>Promise<{entries:Provider[]}>};
export async function discover(directory:Directory,live:()=>boolean){
 // A cold CLI may still be preparing its model list. Only retry discovery.
 try{return (await directory.waitForReady({timeoutMs:12000})).entries}
 catch(e){
  if(!live())throw e;
  return (await directory.waitForReady({timeoutMs:18000})).entries;
 }
}
// Paseo distinguishes the agent from its upstream model provider.
export function modelLabel(agent:string, model:{id:string;label?:string|null;metadata?:unknown}){
 const {id,metadata}=model;
 const label=model.label?.trim()||id;
 const reported=metadata && typeof metadata==="object" && "provider" in metadata
   ? metadata.provider : undefined;
 const source=typeof reported==="string" && reported.trim()
   ? reported.trim()
   : ["omp","pi","opencode"].includes(agent) && id.includes("/") ? id.split("/")[0] : "";
 if(!source || source.toLowerCase()===agent.toLowerCase() ||
    label.toLowerCase().startsWith(source.toLowerCase()+"/"))return label;
 return source+" · "+label;
}
export function choicesFor(entries:Provider[]){
 return entries.filter(available).flatMap(p=>models(p).map(m=>({
   provider:p.provider,model:m.id,label:p.label||p.provider,name:modelLabel(p.provider,m)
 })));
}
export function startupAdvice(error:unknown){
 const msg=String(error).toLowerCase();
 if(/rpc process exited|spawn|enoent|command not found|failed to start/.test(msg))
  return tr("助手进程未能启动。请在办公设置中检查安装与启动命令。","Agent failed to start. Check installation and launch command in Office settings.");
 if(/unauthorized|authentication|\b40[13]\b|not logged in/.test(msg))
  return tr("请检查助手的登录状态和访问权限。","Check agent sign-in and permissions.");
 if(/timeout|timed out|network|econn/.test(msg))
  return tr("主机响应中断。请检查连接及最近对话，避免重复发送。","Connection interrupted. Check the host and recent chats before retrying.");
 return tr("未能确认任务已创建，请先检查最近对话。","Creation unconfirmed. Check recent chats first.");
}
