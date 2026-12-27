import {collectManualCopy} from "./manual-copy";
import {createHash} from "node:crypto";
import type {PluginServerContext} from "@getpaseo/plugin/server";
import {wordCopyInput,wordCopyRpc} from "../shared/word-review";
import type {z} from "zod";
import {writeOffice} from "./office-service";
import {nativeList,nativeSave} from "../shared/word-review";
import {nativeWord} from "./native-engine.js";
import {readCurrent} from "./archive";
import {validateFreeWord,executeWordCopy} from "./office-engine.js";
export async function saveWordCopy(dir:string,input:z.infer<typeof wordCopyInput>){
 const v=wordCopyInput.parse(input);
 return writeOffice(dir,{kind:"replace",source:v.source,name:v.name,...v.edits[0]},{
  async execute(_spec,bytes){
   if(!bytes||createHash("sha256").update(bytes).digest("hex")!==v.sha256)throw Error("原文件已变化，请重新打开");
   if(!v.track){
    try{return await executeWordCopy(v.edits,bytes)}
    catch(error){if(!(error instanceof Error)||!error.message.startsWith("原文跨格式"))throw error}
   }
   await validateFreeWord(bytes);
   const result=await nativeWord(bytes,{edits:v.edits,track:!!v.track,anchor:v.anchor,base:v.base});
   await validateFreeWord(result);
   return result;
  }
 });
}
export function registerWordReview(server:PluginServerContext){
 const jobs=new Set<string>();
 server.handle(nativeList,async(input,{paseo})=>{
   const dir=(await paseo.workspaces.ref(input.workspace).refresh())?.workspaceDirectory;
   if(!dir)throw Error("Workspace unavailable");
   const bytes=await readCurrent(dir,input.source);
   if(createHash("sha256").update(bytes).digest("hex")!==input.sha256)throw Error("Stale file");
   return nativeWord(bytes);
 });
 server.handle(nativeSave,async(input,{paseo})=>{
   const ref=paseo.workspaces.ref(input.workspace),dir=(await ref.refresh())?.workspaceDirectory;
   if(!dir)throw Error("Workspace unavailable");
   const key=JSON.stringify([dir,input.name]);
   if(jobs.has(key)||jobs.size>=2)throw Error("Busy");
   jobs.add(key);
   try{
     const result=await writeOffice(dir,{kind:"replace",source:input.source,name:input.name,before:"review",after:"resolve"},{
       async execute(_,bytes){
        if(!bytes||createHash("sha256").update(bytes).digest("hex")!==input.sha256)throw Error("Stale file");
        await validateFreeWord(bytes);
        const output=await nativeWord(bytes,{choices:input.choices});
        await validateFreeWord(output);
        return output;
       }
     });
     return await collectManualCopy(result,input,"review",metadata=>ref.setMetadata(metadata as Parameters<typeof ref.setMetadata>[0]));
   }finally{jobs.delete(key)}
 });
 server.handle(wordCopyRpc,async(input,{paseo})=>{
  const w=await paseo.workspaces.ref(input.workspace).refresh();
  if(!w?.workspaceDirectory)throw Error("无法确认工作区");
  const k=JSON.stringify([w.workspaceDirectory,input.name]);
  if(jobs.has(k)||jobs.size>=2)throw Error("正在保存文档，请稍后重试");
  jobs.add(k);
  try{return await collectManualCopy(await saveWordCopy(w.workspaceDirectory,input),input,"review",metadata=>paseo.workspaces.ref(input.workspace).setMetadata(metadata as Parameters<ReturnType<typeof paseo.workspaces.ref>["setMetadata"]>[0]));}
  finally{jobs.delete(k);}
 });
}
