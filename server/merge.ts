import {createHash} from "node:crypto";
import type {PluginServerContext} from "@getpaseo/plugin/server";
import {replaceFragment} from "../shared/rewrite";
import {previewRpc,mergeInput,mergeRpc,supported,type MergeInput} from "../shared/merge";
import {manualCopyKey,manualCopy} from "../shared/manual-copy";
import {revisionChains} from "../shared/lineage";
import {compareVersions} from "./version-diff";
import {writeOffice} from "./office-service";
import {executeMerge} from "./office-engine.js";
import {readCurrent} from "./archive";

async function prepare(dir:string,input:MergeInput,metadata:Readonly<Record<string,unknown>>){
 const {before,after,decisions,name}=mergeInput.parse(input);
 const linked=revisionChains(metadata).some(chain=>{
   const ai=chain.at(-1),parent=chain.at(-2);
   return ai?.kind==="agent"&&ai.path===after.path&&ai.sha256===after.version&&parent?.path===before.path&&parent.sha256===before.version;
 });
 if(!linked)throw Error("来源不匹配");
 const {changes,partial}=await compareVersions(dir,before,after);
 if(partial||changes.length!==decisions.length)throw Error("不完整的选择");
 const accepted=changes.flatMap((change,i)=>{
   if(!decisions[i])return [];
   const text=input.rewrites?.[i];
   if(text===undefined)return [change];
   if(!supported(before.path,change))throw Error("不支持重写");
   const next=replaceFragment(before.path,change,text);
   return [{...next,rewritten:true}];
 });
 if(accepted.length>12||accepted.some(c=>!supported(before.path,c)))throw Error("无法安全合并");
 const ext=name.split(".").pop()!,source=before.path;
 const check=(bytes:Uint8Array|undefined,version:string)=>{
   if(!bytes||createHash("sha256").update(bytes).digest("hex")!==version)throw Error("文件已变化");
   return bytes;
 };
 const render=async(bytes:Uint8Array|undefined)=>{
      const original=check(bytes,before.version);
      const proposal=check(await readCurrent(dir,after.path),after.version);
      const merged=await executeMerge(ext,accepted,original,proposal);
      check(await readCurrent(dir,before.path),before.version);
      check(await readCurrent(dir,after.path),after.version);
      return merged;
 };
 return {render,ext,source,name,accepted,changes,after,before};
}

export async function previewMerge(dir:string,input:MergeInput,metadata:Readonly<Record<string,unknown>>){
 const {render,source}=await prepare(dir,input,metadata);
 const bytes=await render(await readCurrent(dir,source));
 if(bytes.length>5*1024*1024)throw Error("预览过大");
 return {data:Buffer.from(bytes).toString("base64")};
}

export async function mergeVersions(dir:string,input:MergeInput,metadata:Readonly<Record<string,unknown>>){
 const {render,ext,source,name,accepted,changes,after,before}=await prepare(dir,input,metadata);
 const result=await writeOffice(dir,ext==="xlsx"?
   {kind:"cell",source,name,sheet:"Sheet1",cell:"A1",before:"",value:null}:
   {kind:"replace",source,name,before:"review",after:"merge",...(ext==="pptx"?{slide:1}:{})},{
    async execute(_,bytes){return render(bytes)}
   });
 return {path:result.path,size:result.size,sha256:result.sha256,source:after.path,sourceSha256:after.version,
   at:Date.now(),mode:"merge" as const,basis:before.path,basisSha256:before.version,accepted:accepted.length,total:changes.length};
}

export function registerMerge(server:PluginServerContext){
 server.handle(previewRpc,async(input,{paseo})=>{
   const w=await paseo.workspaces.ref(input.workspace).refresh();
   if(!w?.workspaceDirectory||!w.metadata)throw Error("工作区不可用");
   return previewMerge(w.workspaceDirectory,input,w.metadata);
 });
 server.handle(mergeRpc,async(input,{paseo})=>{
   const ref=paseo.workspaces.ref(input.workspace),w=await ref.refresh();
   if(!w?.workspaceDirectory||!w.metadata)throw Error("工作区不可用");
   const record=await mergeVersions(w.workspaceDirectory,input,w.metadata);
   try{
     await ref.setMetadata({[manualCopyKey(record.path)]:manualCopy.parse(record)} as Parameters<typeof ref.setMetadata>[0]);
     return {path:record.path,collected:true};
   }catch{return {path:record.path,collected:false}}
 });
}
