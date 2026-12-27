import {opendir,realpath} from "node:fs/promises";
import {join} from "node:path";
import {officePath} from "../shared/reply-files";
export const ignore = new Set([
  "node_modules",
  "vendor",
  "dist",
  "build",
  "__pycache__",
  "target",
  "coverage",
  "folio-history-v1","folio-locations-v1",
]);

// Name-only traversal. Never use search or extract document bodies on page load.
export async function catalog(directory:string){
 const base=await realpath(directory),pending=[""],paths:string[]=[];
 let partial=false,count=0;
 const until=Date.now()+4000;
 outer:while(pending.length){
  const prefix=pending.shift()!,parent=join(base,prefix);
  if(await realpath(parent).catch(()=>null)!==parent){partial=true;continue}
  const stream=await opendir(parent).catch(()=>null);
  if(!stream){partial=true;continue}
  for await(const entry of stream){
   if(++count>5000||paths.length>=500||Date.now()>until){partial=true;break outer}
   const name=entry.name;
   if(name.startsWith(".")||name.startsWith("~$")||entry.isSymbolicLink())continue;
   const path=prefix?prefix+"/"+name:name;
   if(entry.isDirectory()&&!ignore.has(name)&&!/[\\:%?#]/.test(name))pending.push(path);
   if(entry.isFile()&&officePath(path)===path)paths.push(path);
  }
 }
 return {paths:paths.sort((a,b)=>a.localeCompare(b,"zh-CN",{numeric:true})),partial};
}
