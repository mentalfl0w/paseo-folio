// Session storage holds only text. Never restore permissions or agent IDs.
const drafts = new Map<string,string>();
const keyFor=(id:string)=>"folio.composer.v2."+id;
export function draftId(host:string,folder?:string) {
  return folder ? JSON.stringify([host,folder]) : "";
}
export function readDraft(key:string) {
  if(!key)return "";
  if(drafts.has(key))return drafts.get(key)!;
  try{
    const s=sessionStorage.getItem(keyFor(key));
    if(s&&s.length<=12000)return s;
  }catch{}
  return "";
}
export function saveDraft(key:string,value:string) {
  if(!key||value.length>12000)return;
  if(value)drafts.set(key,value);else drafts.delete(key);
  try{
    if(value)sessionStorage.setItem(keyFor(key),value);
    else sessionStorage.removeItem(keyFor(key));
  }catch{}
}
export function sentDraft(key:string,value:string) {
  if(readDraft(key)===value)saveDraft(key,"");
}

// File references live only in this plugin instance and are bound to the actual directory.
import type {Hit} from "../shared/search";
const attachments=new Map<string,Hit[]>();
export function attachmentKey(draft:string,directory:string){
 return draft&&directory?JSON.stringify([draft,directory]):"";
}
export function readFiles(key:string){return attachments.get(key)??[]}
export function saveFiles(key:string,files:Hit[]){
 if(!key)return;
 if(files.length)attachments.set(key,files);else attachments.delete(key);
}
export function addQuote(key:string,hit:Hit){
 if(!key)return false;
 const remaining=readFiles(key).filter(f=>f.path!==hit.path);
 if(remaining.length>=8)return false;
 saveFiles(key,[...remaining,hit]);return true;
}
