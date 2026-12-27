// Keep only composer text in this tab. Never restore permissions, agent IDs or file references.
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
