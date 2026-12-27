import {manualRecords} from "./manual-copy";
import {officePath} from "./reply-files";
type Revision={field:string;path:string;parent:string|null;sha256:string;sourceSha256:string|null;at:number;kind:"manual"|"agent"|"merge"};
const sha=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const path=(x:unknown):x is string=>typeof x==="string"&&officePath(x)===x;
export function revisionChains(meta:Readonly<Record<string,unknown>>):Revision[][]{
 const rows:Revision[]=manualRecords(meta).map(r=>({field:r.field,path:r.path,parent:r.source,sha256:r.sha256,sourceSha256:r.sourceSha256,at:r.at,kind:r.mode==="merge"?"merge":"manual"}));
 for(const [field,value] of Object.entries(meta)){
  if(!field.startsWith("folio.result.")||!value||typeof value!=="object")continue;
  const r=value as Record<string,any>,s=r.source,t=r.receipt;
  if(r.origin!=="writes"||!path(r.path)||typeof r.agent!=="string"||!r.agent||!Number.isFinite(r.at)||!s||!Number.isSafeInteger(s.turn)||s.turn<0||!t||!sha(t.sha256)||!Number.isSafeInteger(t.size)||t.size<=0)continue;
  if(field!=="folio.result."+encodeURIComponent(r.agent)+":"+encodeURIComponent(r.path)+":"+s.turn)continue;
  const parent=s.parent===null?null:path(s.parent)&&s.parent!==r.path&&Array.isArray(s.inputs)&&s.inputs.includes(s.parent)?s.parent:undefined;
  if(parent===undefined||(parent?!sha(t.sourceSha256):t.sourceSha256!==null))continue;
  rows.push({field,path:r.path,parent,sha256:t.sha256,sourceSha256:t.sourceSha256,at:r.at,kind:"agent"});
 }
 // Link a child only to the unique recorded copy of the exact source bytes.
 const parentOf=new Map<string,Revision>();
 for(const child of rows){
  if(!child.parent||!child.sourceSha256)continue;
  const matches=rows.filter(r=>r.field!==child.field&&r.path===child.parent&&r.sha256===child.sourceSha256&&r.at<=child.at);
  if(matches.length===1)parentOf.set(child.field,matches[0]);
 }
 const used=new Set([...parentOf.values()].map(r=>r.field));
 return rows.filter(r=>parentOf.has(r.field)&&!used.has(r.field)).sort((a,b)=>b.at-a.at).slice(0,8).flatMap(r=>{
  const chain=[r],seen=new Set([r.field]);
  for(let p=parentOf.get(r.field);p;p=parentOf.get(p.field)){
   if(seen.has(p.field)||chain.length>=16)return [];
   seen.add(p.field);chain.unshift(p);
  }
  return [chain];
 });
}
