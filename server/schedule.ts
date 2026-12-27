import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {createHash} from "node:crypto";
import {homedir} from "node:os";
import {join} from "node:path";
import type {PluginServerContext} from "@getpaseo/plugin/server";
import {scheduleRpc,detail,cadence,type ScheduleForm,type Action,type ScheduleResult} from "../shared/schedule";

const run=promisify(execFile);
async function cli(...args:string[]){
 const home=process.env.PASEO_HOME||join(homedir(),".paseo");
 const {stdout}=await run(process.platform==="win32"?"paseo.exe":"paseo",["--home",home,"schedule",...args,...(args[0]==="create"?[]:["--json"])],
  {timeout:12000,maxBuffer:2*1024*1024,windowsHide:true});
 return JSON.parse(stdout);
}
function prefix(workspace:string){
 return "Folio-"+createHash("sha256").update(workspace).digest("hex").slice(0,16)+"-";
}
export function createArgs(workspace:string,dir:string,f:ScheduleForm){
 return ["create","--cron",cadence(f),"--timezone",f.zone,"--name",prefix(workspace)+(f.english?"en ":"zh ")+f.title,
  "--provider",f.provider+"/"+f.model,"--cwd",dir,"--no-archive-on-finish","--max-runs",String(f.limit),"--json","--",f.prompt];
}
const active=new Set<string>();
export async function operate(workspace:string,dir:string,action:Action,call=cli):Promise<ScheduleResult>{
 const key=prefix(workspace),mutating=action.kind!=="list"&&action.kind!=="inspect";
 if(mutating&&active.has(key))return {rows:[],status:"busy"};
 let submitted=false;
 try{
  if(mutating)active.add(key);
  const owns=(name:unknown)=>typeof name==="string"&&(name.startsWith(key+"zh ")||name.startsWith(key+"en "));
  if(action.kind==="create"){
   submitted=true;
   await call(...createArgs(workspace,dir,action.form));
  }else if(action.kind!=="list"){
   const job=await call("inspect",action.id);
   if(job.id!==action.id||!owns(job.name)||job.target?.type!=="new-agent"||job.target.config?.cwd!==dir)return {rows:[],status:"changed"};
   if(action.kind==="inspect")return {rows:[],status:"ok",detail:detail.parse({...job,runs:job.runs.slice(-10).reverse()})};
   if(action.kind==="run-once"&&job.runs.some((r:{status:string})=>r.status==="running"))return {rows:[],status:"busy"};
   submitted=true;
   await call(action.kind,action.id);
  }
  const jobs=await call("ls");
  const rows=jobs.filter((j:{name:string})=>owns(j.name)).map((j:{name:string})=>({...j,name:j.name.slice(key.length+3)}));
  return scheduleRpc.output.parse({rows,status:"ok"});
 }catch{return {rows:[],status:submitted?"uncertain":"unavailable"}}
 finally{if(mutating)active.delete(key)}
}
export function registerSchedules(server:PluginServerContext){
 server.handle(scheduleRpc,async({workspace,directory,action},{paseo})=>{
  const w=await paseo.workspaces.ref(workspace).refresh();
  if(w?.workspaceDirectory!==directory)return {rows:[],status:"changed" as const};
  if(action.kind==="create"){
   const {provider,model}=action.form;
   const {entries}=await paseo.providers.waitForReady({timeoutMs:6000});
   if(!entries.some(p=>p.provider===provider&&p.enabled!==false&&p.status==="ready"&&p.models?.some(m=>m.id===model&&m.isSelectable!==false)))
     return {rows:[],status:"changed" as const};
  }
  return operate(workspace,directory,action);
 });
 const runs=new Map<string,{id:string;run:string}>();
 const before=server.addHook("agent.open.before",async({request:r})=>{
  const id=r.labels?.["paseo.schedule-id"],run=r.labels?.["paseo.schedule-run"];
  if(r.reason==="create"&&id&&run&&/^[a-f0-9-]{8,40}$/i.test(id)){
   runs.set(r.agentId,{id,run});if(runs.size>128)runs.delete(runs.keys().next().value!);
  }
 });
 const after=server.addHook("agent.turn.after",async({agent,outcome})=>{
  const entry=runs.get(agent.id);if(!entry)return;
  runs.delete(agent.id);
  try{
   const job=await cli("inspect",entry.id);
   const match=/^Folio-[a-f0-9]{16}-(zh|en) /.exec(job.name);
   if(!match||job.target?.config?.cwd!==agent.cwd)return;
   const en=match[1]==="en",ok=outcome.kind==="completed";
   const delivery=await server.notifications.send({title:en?"Folio schedule":"Folio 定时任务",body:ok?(en?"Run finished. Open to review.":"运行结束，点击查看结果。"):(en?"Run interrupted. Review before retrying.":"运行中断，请检查后重试。"),
    key:"folio-schedule-"+entry.run,open:{type:"agent",agentId:agent.id}});
   console.info("Folio schedule notification",delivery.status);
  }catch{console.warn("Folio schedule notification unavailable")}
 });
 return ()=>{after();before();runs.clear()};
}
