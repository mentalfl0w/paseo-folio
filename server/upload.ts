import {constants} from "node:fs";
import {sentFiles,previewLimit} from "../shared/attachment";
import {randomUUID} from "node:crypto";
import {mkdir,open,rm,lstat,realpath} from "node:fs/promises";
import {join,resolve} from "node:path";
import {z} from "zod";
import {chunkSize,fileLimit,type Stored} from "../shared/upload";

const header=z.object({
 name:z.string().min(1).max(255),mime:z.string().max(200),size:z.number().int().positive().max(fileLimit),
 offset:z.number().int().nonnegative(),id:z.string().optional(),
});

// The plugin API exposes uploaded_file on create, but not DaemonClient.uploadFile.
// Store only on Send, in Paseo's upload directory, outside the user's workspace.
export function uploader(home:string){
 const root=join(home,"uploads");
 const active=new Map<string,{file:Stored;offset:number;timer:NodeJS.Timeout}>();
 return async (data:Uint8Array):Promise<{id:string;file?:Stored}>=>{
   const i=data.indexOf(10);
   if(i<1||i>2048)throw Error("Invalid upload header");
   const h=header.parse(JSON.parse(Buffer.from(data.subarray(0,i)).toString()));
   const bytes=data.subarray(i+1);
   if(!bytes.length||bytes.length!==Math.min(chunkSize,h.size-h.offset))throw Error("Invalid upload length");
   const id=h.id??"upload_"+randomUUID();
   const prior=active.get(id);
   if(h.id!==undefined&&(!prior||prior.offset!==h.offset||prior.file.size!==h.size))throw Error("Upload expired");
   const dir=join(root,id);
   let file:Stored;
   if(prior){
     active.delete(id);clearTimeout(prior.timer);file=prior.file;
   }else{
     const name=h.name.trim();
     if(h.offset||/[\p{Cc}\\/:*?"<>|]/u.test(name)||/[.]$/.test(name)||!name||Buffer.byteLength(name)>245||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))throw Error("Invalid filename");
     const mimeType=/^[\w.+-]+\/[\w.+-]+$/.test(h.mime)?h.mime:"application/octet-stream";
     file={type:"uploaded_file",id,fileName:name,mimeType,path:join(dir,name),size:h.size,
       ...(/^image\/(png|jpeg|webp|gif)$/.test(mimeType)?{role:"image" as const}:{})};
     await mkdir(root,{recursive:true,mode:0o700});
     if(!(await lstat(root)).isDirectory())throw Error("Invalid upload directory");
     await mkdir(dir,{mode:0o700});
   }
   const discard=()=>{active.delete(id);void rm(dir,{recursive:true,force:true}).catch(()=>{})};
   try{
     const out=await open(file.path,prior?"r+":"wx",0o600);
     try{
       let n=0;
       while(n<bytes.length){
         const {bytesWritten}=await out.write(bytes,n,bytes.length-n,h.offset+n);
         if(!bytesWritten)throw Error("Incomplete write");
         n+=bytesWritten;
       }
     }finally{await out.close()}
     const offset=h.offset+bytes.length;
     if(offset===file.size)return {id,file};
     active.set(id,{file,offset,timer:setTimeout(discard,120000).unref()});
     return {id};
   }catch(e){discard();throw e}
 };
}


// Resolve a stored receipt, never a caller-supplied filename or absolute path.
export async function previewChunk(home:string,metadata:unknown,id:string,offset:number){
 const file=sentFiles.parse(metadata).find(f=>f.id===id);
 if(!file||file.size>previewLimit||!Number.isInteger(offset)||offset<0||offset>=file.size)throw Error("Unavailable");
 const base=await realpath(home);
 const path=resolve(base,"uploads",file.id,file.fileName);
 if(await realpath(path)!==path)throw Error("Unavailable");
 const input=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0));
 try{
   const stat=await input.stat();
   if(!stat.isFile()||stat.size!==file.size||stat.nlink!==1)throw Error("Changed");
   const bytes=Buffer.alloc(Math.min(chunkSize,file.size-offset));
   const read=await input.read(bytes,0,bytes.length,offset);
   if(read.bytesRead!==bytes.length)throw Error("Incomplete");
   return new Uint8Array(bytes);
 }finally{await input.close()}
}
