import {manualRecords} from "../shared/manual-copy";
import {officePath} from "../shared/reply-files";
import {locate} from "./locations";
import type {Listing} from "../shared/catalog";

export const reviewKey="folio.checklist.v1";
export function reviewList(meta:Readonly<Record<string,unknown>>){
 const raw=meta[reviewKey];
 return Array.isArray(raw)?[...new Set<string>(raw.filter(p=>typeof p==="string"&&officePath(p)===p))].slice(0,100):[];
}
type Result={path:string;agent:string;origin:string;source?:{inputs:string[]}|null};
export function connections(path:string,rows:Result[],meta:Readonly<Record<string,unknown>>,data:Listing){
 const agents=new Set<string>(),inputs=new Set<string>(),outputs=new Set<string>();
 const link=(from:string,to:string)=>{
  const a=locate(data,from),b=locate(data,to);
  if(a===path&&b!==path)outputs.add(b);
  if(b===path&&a!==path)inputs.add(a);
  return a===path||b===path;
 };
 for(const row of rows){
  if(locate(data,row.path)===path)agents.add(row.agent);
  if(row.origin==="writes")for(const input of row.source?.inputs??[]){
    if(link(input,row.path))agents.add(row.agent);
  }
 }
 for(const r of manualRecords(meta))link(r.source,r.path);
 return {agents:[...agents],inputs:[...inputs],outputs:[...outputs]};
}
