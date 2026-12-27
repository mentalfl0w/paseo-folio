import {officePath} from "../shared/reply-files";

export const pinKey="folio.pins.v1";
export const groupPrefix="folio.bundle.v1.";
export const maxPins=50;
export const maxGroups=16;

function files(value:unknown,limit:number){
  if(!Array.isArray(value)||value.length>limit)return [];
  return [...new Set<string>(value.filter(p=>typeof p==="string"&&officePath(p)===p))];
}
export function shelf(meta:Record<string,unknown>){
  const pins=files(meta[pinKey],maxPins);
  const groups=Object.entries(meta).flatMap(([key,value])=>{
    if(!key.startsWith(groupPrefix)||!value||typeof value!=="object")return [];
    const {name,paths}=value as {name?:unknown;paths?:unknown};
    const items=files(paths,8);
    if(typeof name!=="string"||!name.trim()||name.length>28||!items.length)return [];
    return [{key,name,items}];
  }).sort((a,b)=>b.key.localeCompare(a.key));
  return {pins,groups};
}
export function resolveGroup(items:string[],available:string[]){
  const paths=new Set(available);
  return {found:items.filter(p=>paths.has(p)),missing:items.filter(p=>!paths.has(p))};
}
