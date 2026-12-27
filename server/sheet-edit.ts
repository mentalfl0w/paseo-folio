import {collectManualCopy} from "./manual-copy";
import {createHash} from "node:crypto";
import type {PluginServerContext} from "@getpaseo/plugin/server";
import {sheetCopyInput,sheetCopyRpc} from "../shared/sheet-edit";
import type {z} from "zod";
import {writeOffice} from "./office-service";
import {executeSheetValues} from "./office-engine.js";
export async function saveSheetCopy(dir:string,input:z.infer<typeof sheetCopyInput>){
 const v=sheetCopyInput.parse(input);
 // Reuse the existing path guard and atomic no-clobber publication. Compare
 // the complete original file, not only the edited cell values.
 return writeOffice(dir,{kind:"cell",source:v.source,name:v.name,...v.edits[0]},{
  async execute(_spec,bytes){
   if(!bytes||createHash("sha256").update(bytes).digest("hex")!==v.sha256)throw Error("原文件已变化，请重新打开");
   return executeSheetValues(v.edits,bytes);
  }
 });
}
export function registerSheetEditor(server:PluginServerContext){
 const jobs=new Set<string>();
 server.handle(sheetCopyRpc,async(input,{paseo})=>{
  const w=await paseo.workspaces.ref(input.workspace).refresh();
  if(!w?.workspaceDirectory)throw Error("无法确认工作区");
  const k=JSON.stringify([w.workspaceDirectory,input.name]);
  if(jobs.has(k)||jobs.size>=2)throw Error("正在保存表格，请稍后重试");
  jobs.add(k);
  try{return await collectManualCopy(await saveSheetCopy(w.workspaceDirectory,input),input,"values",metadata=>paseo.workspaces.ref(input.workspace).setMetadata(metadata as Parameters<ReturnType<typeof paseo.workspaces.ref>["setMetadata"]>[0]));}
  finally{jobs.delete(k);}
 });
}
