import {createHash} from "node:crypto";
import type {PluginServerContext} from "@getpaseo/plugin/server";
import {archive,inspect,readCurrent} from "./archive";
import {readDocument,snapshotPage} from "./work-read";
import {align} from "./version-diff";
import {reviewRpc,type ReviewRequest,type Report} from "../shared/review";

type Access=ReturnType<typeof archive>;
const digest=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex");
export async function review(access:Access,dir:string,q:ReviewRequest):Promise<Report>{
 const {workspace,path,op,baseline,expected}=q;
 const file=await inspect(dir,path,true);
 if(file.status!=="ready")return {status:file.status};
 if(!file.size)return {status:"invalid"};
 let version:string;
 try{version=digest(await readCurrent(dir,path))}catch{return {status:"blocked"}}
 if((expected&&expected!==version)||(!expected&&(op==="approve"||op==="revise")))return {status:"stale"};
 const result:Report={...file,status:"ready",version};
 try{
  const page=await readDocument(dir,{path,version,limit:40,offset:0},undefined,"compare");
  if(op==="preview"){
   result.sample=page.items.slice(0,5).map(x=>x.location+"　"+x.text.slice(0,240));
   result.partial=page.partial||page.nextOffset!==null;
   if(baseline&&baseline.version!==version){
    try{
     const old=await access(workspace,dir,baseline.path,"copy",undefined,baseline.id);
     if(!old.bytes||digest(old.bytes)!==baseline.version)throw Error("expired");
     const prior=await snapshotPage(dir,baseline.path,old.bytes,baseline.version);
     const diff=align(prior.items,page.items,/\.xlsx$/i.test(path));
     result.changes=diff.changes;
     result.partial ||= diff.partial||prior.partial||prior.nextOffset!==null;
    }catch{result.expired=true}
   }
  }
 }catch(e){
  return {status:String(e).includes("正忙")?"busy":String(e).includes("变化")?"stale":"invalid"};
 }
 if(op==="collect"||op==="approve"||op==="revise"){
  try{
   let base=baseline;
   if(op!=="revise"||!base){
    const saved=await access(workspace,dir,path,"save");
    const id=saved.rows[0]?.id;
    if(!id)return {status:"blocked"};
    const stored=await access(workspace,dir,path,"copy",undefined,id);
    if(!stored.bytes||digest(stored.bytes)!==version)return {status:"stale"};
    base={path,id,version};
   }
   if(digest(await readCurrent(dir,path))!==version)return {status:"stale"};
   result.receipt={baseline:base,version,at:Date.now(),decision:op==="approve"?"approved":op==="revise"?"revise":"pending"};
  }catch{return {status:"blocked"}}
 }
 return result;
}
export function registerReview(server:PluginServerContext,access:Access){
 server.handle(reviewRpc,async(q,{paseo})=>{
  const dir=(await paseo.workspaces.ref(q.workspace).refresh())?.workspaceDirectory;
  if(!dir)throw Error("工作区不可用");
  return review(access,dir,q);
 });
}
