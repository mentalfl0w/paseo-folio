import {signature} from "../shared/anchor";
import {documentTarget,isDocumentPanel} from "./reader-target";
import type {PluginWorkspaceLayoutState} from "@getpaseo/plugin/client";
export type Passage={originTab?:string;fileId?:string;stamp?:string;signature?:string;index:number;paragraph:string;path:string;label:string};
export function chatTabs(s:PluginWorkspaceLayoutState,all=false){
 const chats=s.tabs.flatMap(t=>t.panelId.startsWith("paseo/")&&typeof t.params.agentId==="string"&&s.panes.some(p=>p.kind==="main"&&p.id===t.paneId)?[{id:t.params.agentId,tabId:t.id,title:t.title,visible:s.panes.some(p=>p.activeTabId===t.id)}]:[]);
 const visible=chats.filter(t=>t.visible);
 return !all&&visible.length?visible:chats;
}
export function splitShare(width:number,base=14){
 // Reserve room for the composer. Paseo owns subsequent drag resizing.
 return Math.min(.61,Math.max(.5,1-Math.max(430,base*27)/Math.max(1,width)));
}
export function locateParagraph(lines:string[],index:number,text:string){
 if(!text)return -1;
 if(lines[index]===text)return index;
 const first=lines.indexOf(text);
 return first>=0&&first===lines.lastIndexOf(text)?first:-1;
}
const pending=new Map<string,Passage>();
const views=new Map<string,(p:Passage)=>void>();
export function reveal(key:string,p:Passage){
 const view=views.get(key);
 if(view)return view(p);
 pending.set(key,p);
 setTimeout(()=>{if(pending.get(key)===p)pending.delete(key)},15000);
}
export function listen(key:string,fn:(p:Passage)=>void){
 views.set(key,fn);
 const item=pending.get(key);
 if(item){pending.delete(key);fn(item)}
 return ()=>{if(views.get(key)===fn)views.delete(key)};
}
export const passageBridge=String.raw`<style>article p[data-folio-mark]{background:#ffedab!important;outline:3px solid #b57821;outline-offset:4px;border-radius:3px}</style>
<script>(()=>{
 const paragraphs=()=>Array.from(document.querySelectorAll('main article p')).filter(p=>p.textContent.trim());
 function capture(){
  const s=getSelection();
  if(!s||s.isCollapsed||!s.rangeCount)return;
  const range=s.getRangeAt(0),rows=paragraphs(),index=rows.findIndex(p=>range.intersectsNode(p));
  const text=s.toString().trim().slice(0,4000);
  if(index>=0&&text)parent.postMessage({kind:"folio-selection",text,index,paragraph:rows[index].textContent.trim()},"*");
 }
 document.addEventListener("mouseup",capture);
 document.addEventListener("keyup",capture);
 document.addEventListener("touchend",()=>setTimeout(capture,200));
 addEventListener("message",e=>{
  if(e.source!==parent||e.data?.kind!=="folio-reveal")return;
  const {index,paragraph}=e.data,rows=paragraphs();
  const lines=rows.map(p=>p.textContent.trim());
  const hashes=e.data.signature?lines.map((${signature.toString()})):[];
  const match=e.data.signature?(${locateParagraph.toString()})(hashes,-1,e.data.signature):(${locateParagraph.toString()})(lines,index,paragraph);
  document.querySelectorAll("[data-folio-mark]").forEach(p=>p.removeAttribute("data-folio-mark"));
  const node=rows[match];
  if(node){
   getSelection()?.removeAllRanges();node.setAttribute("data-folio-mark","");
   dispatchEvent(new Event("folio-navigate"));
   requestAnimationFrame(()=>node.scrollIntoView({block:"center"}));
  }
  parent.postMessage({kind:"folio-revealed",found:!!node},"*");
 });
})();</script>`;

import {isReadable} from "./reader-target";
import type {PluginWorkspaceLayout} from "@getpaseo/plugin/client";
// The Web chip exposes a title and a label, not the SDK attachment ID.
// Never redirect an old chip to a different file if those visible fields collide.
const cache=new Map<string,Passage|null>();
const lookup=(scope:string,label:string,title:string)=>JSON.stringify(["folio.passage.1",scope,label,title]);
type Saved={fileId?:string;stamp?:string;key:string;path:string;index:number;signature:string};
const slot=(scope:string)=>"folio.anchors.2."+signature(scope);
function read(scope:string):Saved[]{
 const data=JSON.parse(localStorage.getItem(slot(scope))||"null");
 return data?.scope===scope&&Array.isArray(data.rows)?data.rows.slice(0,200):[];
}
export function restorePassage(scope:string,label:string,title:string):Passage|undefined{
 try{
  const saved=read(scope).find(r=>r?.key===signature(lookup(scope,label,title)));
  if(saved&&typeof saved.path==="string"&&isReadable(saved.path)&&Number.isSafeInteger(saved.index)&&saved.index>=0&&typeof saved.signature==="string"&&/^\d+-\d+-\d+$/.test(saved.signature))
    return {fileId:saved.fileId,stamp:saved.stamp,path:saved.path,index:saved.index,signature:saved.signature,label,paragraph:""};
 }catch{}
}
export function rememberPassage(scope:string,p:Passage,title:string){
 const key=lookup(scope,p.label,title);
 const old=cache.get(key);
 try{
  const rows=read(scope),id=signature(key);
  const previous=rows.find(r=>r.key===id);
  const hash=signature(p.paragraph);
  const collision=previous&&(previous.path!==p.path||previous.signature!==hash);
  const entry={key:id,fileId:p.fileId,stamp:p.stamp,path:collision?"":p.path,index:p.index,signature:hash};
  localStorage.setItem(slot(scope),JSON.stringify({scope,rows:[entry,...rows.filter(r=>r.key!==id)].slice(0,200)}));
  if(collision){cache.set(key,null);return}
 }catch{/* Offline or restricted storage keeps session-only navigation. */}
 if(old===null||old&&(old.path!==p.path||old.paragraph!==p.paragraph)){
  cache.set(key,null);return;
 }
 cache.set(key,{fileId:p.fileId,stamp:p.stamp,path:p.path,label:p.label,index:p.index,paragraph:p.paragraph});
 if(cache.size>100)cache.delete(cache.keys().next().value!);
}
export function savedSources(scope:string){
 try{return read(scope).filter(r=>r&&typeof r.path==="string"&&isReadable(r.path)&&Number.isSafeInteger(r.index)&&r.index>=0&&typeof r.signature==="string"&&/^\d+-\d+-\d+$/.test(r.signature))}
 catch{return []}
}
export function clearSources(scope:string){
 try{
  localStorage.removeItem(slot(scope));
  for(const key of cache.keys())if(JSON.parse(key)[1]===scope)cache.delete(key);
  return true;
 }catch{return false}
}
export function bindPassages(anchor:HTMLElement,scope:string,api:PluginWorkspaceLayout,agent:string,base:number,compact:boolean,resolve?:(p:Passage)=>Promise<string>){
 const pane=anchor?.closest<HTMLElement>('[data-testid^="workspace-pane-"]');
 if(!pane)return;
 let serial=0;
 async function click(ev:MouseEvent){
  const b=(ev.target as Element)?.closest?.("button");
  if(!b)return;
  const pill=b.closest('[data-testid="composer-plugin-resource-attachment-pill"]');
  if(pill?pill.querySelector("button")!==b:!b.closest('[data-testid="user-message"] [data-testid="attachment-line"]'))return;
  const parts=b.querySelectorAll('[dir="auto"]');
  const label=parts[1]?.textContent,title=parts[0]?.textContent;
  if(!label||!title||!(label.startsWith("摘录 · ")||label.startsWith("Excerpt · ")))return;
  const key=lookup(scope,label,title);
  const p=cache.has(key)?cache.get(key):restorePassage(scope,label,title);
  if(!p||!isReadable(p.path))return;
  const n=++serial;
  let path=p.path;
  if(resolve&&p.fileId){
   ev.preventDefault();ev.stopPropagation();
   try{path=await resolve(p)}catch{return}
   if(serial!==n||!isReadable(path))return;
  }
  const s=api.get(),chat=s.tabs.find(t=>t.params.agentId===agent&&s.panes.some(x=>x.activeTabId===t.id));
  if(!chat?.paneId)return;
  ev.preventDefault();ev.stopPropagation();
  const main=s.panes.filter(x=>x.kind==="main");
  const width=pane!.clientWidth;
  const split=!compact&&width>=920&&main.length===1;
  const peer=main.find(x=>x.id!==chat.paneId&&s.tabs.some(t=>t.id===x.activeTabId&&isDocumentPanel(t.panelId)));
  const [host,workspace]=JSON.parse(scope);
  const loc=api.open(documentTarget(path),{placement:peer?{type:"pane",paneId:peer.id}:split?{type:"split",side:"right",paneId:chat.paneId,size:splitShare(width,base)}:{type:"focused"}});
  reveal(JSON.stringify([host,workspace,loc.tabId]),{...p,path,originTab:chat.id});
 }
 pane.addEventListener("click",click,true);
 return ()=>{serial++;pane.removeEventListener("click",click,true)};
}
