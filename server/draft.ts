import {createHash,randomUUID} from "node:crypto";
import {constants} from "node:fs";
import {open,lstat,realpath,mkdir,readdir,rename,unlink} from "node:fs/promises";
import {join,resolve,sep} from "node:path";
import type {PluginServerContext} from "@getpaseo/plugin/server";
import {draftInput,draftRecord,draftGetRpc,draftPutRpc,draftDeleteRpc,type DraftRecord} from "../shared/draft";
import {freeWordEncodedLimit} from "../shared/free-office";
import {officePath} from "../shared/reply-files";
import {readCurrent} from "./archive";
import {verifyFreeCopy} from "./free-office";
const sha=(v:string|Uint8Array)=>createHash("sha256").update(v).digest("hex");
const recordLimit=freeWordEncodedLimit+4096;
const draftName=/^[a-f0-9]{64}\.json$/;
const tempName=/^\.[a-f0-9-]{36}\.tmp$/;
const absent=(e:unknown)=>typeof e==="object"&&e!==null&&"code" in e&&e.code==="ENOENT";

// A single serialized private host store. CAS protects two editor instances;
// only explicit user operations can write/delete. No model tool exposes drafts.
export function createDraftStore(home:string,limits={entries:16,bytes:40*1024*1024}){
 let chain:Promise<unknown>=Promise.resolve();
 const serial=<T>(fn:()=>Promise<T>)=>{
  const next=chain.then(fn,fn);chain=next.catch(()=>{});return next;
 };
 async function scope(workspace:string,dir:string,source:string,create=false){
  if(!workspace||officePath(source)!==source||! /\.(docx|xlsx|pptx)$/.test(source))throw Error("无效草稿路径");
  const base=await realpath(dir),root=join(await realpath(home),"folio-drafts-v1");
  if(root===base||root.startsWith(base+sep))throw Error("草稿目录不能在工作区内");
  if(create)await mkdir(root,{mode:0o700}).catch(e=>{if(e.code!=="EEXIST")throw e});
  const stat=await lstat(root).catch(e=>{if(absent(e))return null;throw e});
  if(!stat)return null;
  if(!stat.isDirectory()||stat.isSymbolicLink()||await realpath(root)!==root)throw Error("草稿目录无效");
  const name=sha(JSON.stringify([workspace,base,source]))+".json";
  return {base,root,name,path:join(root,name)};
 }
 async function read(path:string):Promise<DraftRecord|null>{
  const st=await lstat(path).catch(e=>{if(absent(e))return null;throw e});
  if(!st)return null;
  if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>recordLimit)throw Error("草稿文件无效");
  const f=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW||0));
  try{
   const now=await f.stat();
   if(now.dev!==st.dev||now.ino!==st.ino||now.size!==st.size)throw Error("草稿已变化");
   const raw=Buffer.alloc(now.size);
   if((await f.read(raw,0,raw.length,0)).bytesRead!==raw.length)throw Error("草稿读取不完整");
   const v=draftRecord.parse(JSON.parse(raw.toString("utf8")));
   const bytes=Buffer.from(v.data,"base64");
   if(bytes.toString("base64")!==v.data||sha(bytes)!==v.draftSha256)throw Error("草稿校验失败");
   return v;
  }finally{await f.close();}
 }
 return {
  get(workspace:string,dir:string,source:string){
   return serial(async()=>{const loc=await scope(workspace,dir,source);if(!loc)return null;const draft=await read(loc.path);if(draft)draftInput({workspace,source,name:draft.name,sha256:draft.sha256,data:draft.data});return draft;});
  },
  put(dir:string,input:Parameters<typeof draftInput>[0],expected:string|null){
   return serial(async()=>{
    const v=draftInput(input),loc=await scope(v.workspace,dir,v.source,true);
    if(!loc)throw Error("无法创建草稿目录");
    const prior=await read(loc.path);
    if((prior?.revision??null)!==expected)throw Error("草稿已被其他客户端更新");
    const data=Buffer.from(v.data,"base64");
    if(data.toString("base64")!==v.data)throw Error("无效草稿内容");
    // Reuse the same document validation and original SHA-256 binding as save.
    await verifyFreeCopy(v.source,v.sha256,data,await readCurrent(loc.base,v.source));
    const record=draftRecord.parse({name:v.name,sha256:v.sha256,data:v.data,revision:randomUUID(),at:Date.now(),draftSha256:sha(data)});
    const encoded=Buffer.from(JSON.stringify(record));
    let count=0,total=encoded.length;
    for(const file of await readdir(loc.root)){
     if(file===loc.name)continue;
     const p=join(loc.root,file);
     if(tempName.test(file)){
      // A previous interrupted write is not a committed draft. Only remove
      // our own regular single-link temporary files, never unknown files.
      const st=await lstat(p);
      if(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1)await unlink(p);
      continue;
     }
     if(!draftName.test(file))continue;
     const st=await lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error("草稿目录无效");
     count++;total+=st.size;
    }
    if(count>=limits.entries||total>limits.bytes)throw Error("主机草稿空间已满，请先清理草稿");
    const temp=join(loc.root,"."+randomUUID()+".tmp");
    let f:Awaited<ReturnType<typeof open>>|undefined;
    try{
     f=await open(temp,"wx",0o600);await f.writeFile(encoded);await f.sync();await f.close();f=undefined;
     await rename(temp,loc.path);
     // Directory sync on platforms supporting it; the draft is already published.
     try{const d=await open(loc.root,"r");try{await d.sync()}finally{await d.close()}}catch{}
    }finally{await f?.close().catch(()=>{});await unlink(temp).catch(()=>{});}
    return {revision:record.revision,at:record.at};
   });
  },
  remove(workspace:string,dir:string,source:string,expected:string){
   return serial(async()=>{
    const loc=await scope(workspace,dir,source);if(!loc)return false;
    const prior=await read(loc.path);
    if(!prior||prior.revision!==expected)return false;
    await unlink(loc.path);return true;
   });
  },
 };
}
export function registerDrafts(server:PluginServerContext,home:string){
 const store=createDraftStore(home);
 server.handle(draftGetRpc,async({workspace,source},{paseo})=>{
  const dir=(await paseo.workspaces.ref(workspace).refresh())?.workspaceDirectory;if(!dir)throw Error("无法确认工作区");
  return {draft:await store.get(workspace,dir,source)};
 });
 server.handle(draftPutRpc,async({expected,...input},{paseo})=>{
  const dir=(await paseo.workspaces.ref(input.workspace).refresh())?.workspaceDirectory;if(!dir)throw Error("无法确认工作区");
  return store.put(dir,input,expected);
 });
 server.handle(draftDeleteRpc,async({workspace,source,expected},{paseo})=>{
  const dir=(await paseo.workspaces.ref(workspace).refresh())?.workspaceDirectory;if(!dir)throw Error("无法确认工作区");
  return {removed:await store.remove(workspace,dir,source,expected)};
 });
}
