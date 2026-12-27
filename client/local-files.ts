import {chunkSize,fileLimit,frame,type Stored} from "../shared/upload";
import {tr} from "./lang";

// Browser handles stay in memory, never in sessionStorage or across workspaces.
export type LocalFile={id:string;file:File;stored?:Stored};
const drafts=new Map<string,LocalFile[]>();
export const localFiles=(key:string)=>drafts.get(key)??[];
export function remember(key:string,items:LocalFile[]){
 if(items.length)drafts.set(key,items);else drafts.delete(key);
}
export function addLocal(current:LocalFile[],files:File[]){
 const next=[...current];
 for(const file of files){
   if(!file.size||file.size>fileLimit)throw Error(tr("请选择非空文件，每份不超过 25 MB。","Choose non-empty files up to 25 MB each."));
   if(next.length>=8)throw Error(tr("最多添加 8 个本地文件。","Attach up to 8 local files."));
   next.push({id:crypto.randomUUID(),file});
 }
 return next;
}
export async function uploadLocal(items:LocalFile[],send:(bytes:Uint8Array)=>Promise<{id:string;file?:Stored}>,progress:(n:number)=>void){
 const files:Stored[]=[];
 for(const [index,item] of items.entries()){
   progress(index+1);
   if(!item.stored){
     let id:string|undefined;
     for(let offset=0;offset<item.file.size;offset+=chunkSize){
       const result=await send(await frame(item.file,offset,id));
       id=result.id;
       if(result.file)item.stored=result.file;
     }
   }
   if(!item.stored)throw Error("Incomplete upload");
   files.push(item.stored);
 }
 return files;
}
