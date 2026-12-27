import {collectManualCopy} from "./manual-copy";
import {createHash} from "node:crypto";
import {freeWordInput,freeWordRpc,freeWordLimit,freeSheetInput,freeSheetRpc,freePresentationInput,freePresentationRpc} from "../shared/free-office";
import type {PluginServerContext} from "@getpaseo/plugin/server";
import type {z} from "zod";
import {writeOffice} from "./office-service";
import {validateFreeWord,inspectFreeSheet,verifyPresentationCopy} from "./office-engine.js";

export async function verifyFreeCopy(source:string,sha256:string,data:Buffer,bytes?:Uint8Array){
 if(!bytes||createHash("sha256").update(bytes).digest("hex")!==sha256)throw Error("原文件已变化，请重新打开");
 if(!data.length||data.length>freeWordLimit)throw Error("文件大小超限");
 if(source.endsWith(".docx")){await validateFreeWord(bytes);await validateFreeWord(data);return data;}
 if(source.endsWith(".xlsx")){
  const original=await inspectFreeSheet(bytes),copy=await inspectFreeSheet(data);
  if(JSON.stringify(original.map(s=>s.info.name))!==JSON.stringify(copy.map(s=>s.info.name)))throw Error("工作表结构已改变，暂不支持");
  return data;
 }
 if(source.endsWith(".pptx"))return verifyPresentationCopy(bytes,data);
 throw Error("文件类型不支持");
}
function decode(data:string){
 const bytes=Buffer.from(data,"base64");
 if(!bytes.length||bytes.length>freeWordLimit||bytes.toString("base64")!==data)throw Error("无效导出内容或大小超限");
 return bytes;
}
export async function saveFreeWord(dir:string,input:z.infer<typeof freeWordInput>){
 const v=freeWordInput.parse(input),data=decode(v.data);
 return writeOffice(dir,{kind:"replace",source:v.source,name:v.name,before:"free",after:"copy"},{execute:(_spec,bytes)=>verifyFreeCopy(v.source,v.sha256,data,bytes)});
}
export async function saveFreeSheet(dir:string,input:z.infer<typeof freeSheetInput>){
 const v=freeSheetInput.parse(input),data=decode(v.data);
 return writeOffice(dir,{kind:"cell",source:v.source,name:v.name,sheet:"Sheet1",cell:"A1",before:"",value:null},{execute:(_spec,bytes)=>verifyFreeCopy(v.source,v.sha256,data,bytes)});
}
export async function saveFreePresentation(dir:string,input:z.infer<typeof freePresentationInput>){
 const v=freePresentationInput.parse(input),data=decode(v.data);
 return writeOffice(dir,{kind:"replace",source:v.source,name:v.name,before:"free",after:"copy",slide:1},{execute:(_spec,bytes)=>verifyFreeCopy(v.source,v.sha256,data,bytes)});
}
export function registerFreeOffice(server:PluginServerContext){
 const jobs=new Set<string>();
 server.handle(freeWordRpc,async(input,{paseo})=>{
  const w=await paseo.workspaces.ref(input.workspace).refresh();
  if(!w?.workspaceDirectory)throw Error("无法确认工作区");
  const k=JSON.stringify([w.workspaceDirectory,input.name]);
  if(jobs.has(k)||jobs.size>=2)throw Error("正在保存文档，请稍后重试");
  jobs.add(k);
  try{return await collectManualCopy(await saveFreeWord(w.workspaceDirectory,input),input,"free",metadata=>paseo.workspaces.ref(input.workspace).setMetadata(metadata as Parameters<ReturnType<typeof paseo.workspaces.ref>["setMetadata"]>[0]));}
  finally{jobs.delete(k);}
 });
 server.handle(freeSheetRpc,async(input,{paseo})=>{
  const w=await paseo.workspaces.ref(input.workspace).refresh();
  if(!w?.workspaceDirectory)throw Error("无法确认工作区");
  const k=JSON.stringify([w.workspaceDirectory,input.name]);
  if(jobs.has(k)||jobs.size>=2)throw Error("正在保存文件，请稍后重试");
  jobs.add(k);
  try{return await collectManualCopy(await saveFreeSheet(w.workspaceDirectory,input),input,"free",metadata=>paseo.workspaces.ref(input.workspace).setMetadata(metadata as Parameters<ReturnType<typeof paseo.workspaces.ref>["setMetadata"]>[0]));}finally{jobs.delete(k);}
 });
 server.handle(freePresentationRpc,async(input,{paseo})=>{
  const w=await paseo.workspaces.ref(input.workspace).refresh();
  if(!w?.workspaceDirectory)throw Error("无法确认工作区");
  const k=JSON.stringify([w.workspaceDirectory,input.name]);
  if(jobs.has(k)||jobs.size>=2)throw Error("正在保存文件，请稍后重试");
  jobs.add(k);
  try{return await collectManualCopy(await saveFreePresentation(w.workspaceDirectory,input),input,"free",metadata=>paseo.workspaces.ref(input.workspace).setMetadata(metadata as Parameters<ReturnType<typeof paseo.workspaces.ref>["setMetadata"]>[0]));}finally{jobs.delete(k);}
 });
}
