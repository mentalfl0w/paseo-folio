import {collectManualCopy} from "./manual-copy";
import {createHash} from "node:crypto";
import type {PluginServerContext} from "@getpaseo/plugin/server";
import {wordCopyInput,wordCopyRpc} from "../shared/word-review";
import type {z} from "zod";
import {writeOffice} from "./office-service";
import {executeWordCopy} from "./office-engine.js";
export async function saveWordCopy(dir:string,input:z.infer<typeof wordCopyInput>){
 const v=wordCopyInput.parse(input);
 return writeOffice(dir,{kind:"replace",source:v.source,name:v.name,...v.edits[0]},{
  async execute(_spec,bytes){
   if(!bytes||createHash("sha256").update(bytes).digest("hex")!==v.sha256)throw Error("原文件已变化，请重新打开");
   return executeWordCopy(v.edits,bytes);
  }
 });
}
export function registerWordReview(server:PluginServerContext){
 const jobs=new Set<string>();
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
