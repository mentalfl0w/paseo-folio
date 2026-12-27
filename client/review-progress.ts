import {tr} from "./lang";
import {z} from "zod";
import {replacements} from "../shared/rewrite";

const format=z.object({
 choices:z.array(z.boolean().nullable()).min(1).max(60),
 position:z.number().int().min(0),name:z.string().max(256),rewrites:replacements,
}).strict();
export type Progress=z.infer<typeof format>;
type Revision={path:string;sha256:string};
export const progressKey=(host:string,workspace:string,a:Revision,b:Revision)=>
 "folio.review.v1."+JSON.stringify([host,workspace,a.path,a.sha256,b.path,b.sha256]);

// No source files, model instructions or preview bytes in local storage.
export function progressStore(key:string,total:number){
 let previous:string|null=null;
 function load(){
  previous=localStorage.getItem(key);
  if(!previous)return null;
  const p=format.parse(JSON.parse(previous));
  if(p.choices.length!==total||p.position>=total||Object.keys(p.rewrites).some(k=>Number(k)>=total))throw Error(tr("进度不匹配","Progress mismatch"));
  return p;
 }
 function store(state:Progress|null){
  if(localStorage.getItem(key)!==previous)throw Error(tr("另一个窗口已更新进度","Progress updated in another window"));
  const next=state?JSON.stringify(format.parse(state)):null;
  if(next===null)localStorage.removeItem(key);else localStorage.setItem(key,next);
  previous=next;
 }
 return {load,store};
}
