import type {Listing} from "../shared/catalog";
import {officePath} from "../shared/reply-files";
export const locate=(data:Listing|null|undefined,path:string)=>data?.moves[path]??path;
export const anchorKey="folio.anchors.v1";
export function anchors(raw:unknown){
  return Object.fromEntries(Object.entries(raw&&typeof raw==="object"?raw:{}).filter(([p,id])=>
    officePath(p)===p&&typeof id==="string"&&/^[a-f0-9]{64}$/.test(id))) as Record<string,string>;
}
export function mapShelf(raw:unknown,data?:Listing|null){
  const known=anchors(raw),current=new Map(Object.entries(data?.ids??{}).map(([p,id])=>[id,p]));
  return (path:string)=>current.get(known[path])??locate(data,path);
}
