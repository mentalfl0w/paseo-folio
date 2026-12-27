import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { join } from "node:path";
import { pluginInfo, pluginInventoryRpc } from "../shared/capability";
import type { PluginServerContext } from "@getpaseo/plugin/server";
const run=promisify(execFile);
const clean=(s:unknown,fallback:string)=>typeof s==="string"?s.replace(/[\x00-\x1f\x7f]/g," ").slice(0,128).trim()||fallback:fallback;
export function sanitizeInventory(raw:unknown){
  if(!Array.isArray(raw))throw Error("Unexpected plugin inventory");
  const seen=new Set<string>(),plugins=[];
  for(const item of raw.slice(0,80)){
    if(!item||typeof item!=="object"||Array.isArray(item))continue;
    const id=clean(item.id,"");
    if(!id||seen.has(id)||!/^[\w.@/-]+$/.test(id))continue;
    const p=pluginInfo.safeParse({id,name:clean(item.name,id),enabled:item.enabled,status:item.status,required:item.required===true});
    if(p.success){plugins.push(p.data);seen.add(id)}
  }
  return {status:"ready" as const,plugins,partial:raw.length>80||plugins.length!==raw.length};
}
export async function inventory(){
  try{
    // Use the official read-only CLI. Neither private daemon config nor plugin paths
    // or logs are sent to the client. No shell, no caller-supplied command or args.
    const home=process.env.PASEO_HOME||join(homedir(),".paseo");
    const {stdout}=await run(process.platform==="win32"?"paseo.exe":"paseo",["--home",home,"plugin","ls","--json"],{timeout:6500,maxBuffer:512*1024,windowsHide:true});
    return sanitizeInventory(JSON.parse(stdout));
  }catch{return {status:"unavailable" as const,plugins:[],partial:false}}
}
export function registerInventory(server:PluginServerContext){
  let active:ReturnType<typeof inventory>|undefined;
  server.handle(pluginInventoryRpc,()=>active??(active=inventory().finally(()=>{active=undefined})));
}
