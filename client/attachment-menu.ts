import {chatRoot} from "./chat-root";
import {tr} from "./lang";
import type {PluginHostProps} from "@getpaseo/plugin/client";

export const shortcuts=[
  {id:"file",icon:"Files",title:()=>tr("引用文件","Reference a file")},
  {id:"templates",icon:"FileText",title:()=>tr("办公模板","Templates")},
  {id:"skills",icon:"Sparkles",title:()=>tr("技能与命令","Skills and commands")},
  {id:"history",icon:"History",title:()=>tr("引用历史对话","Quote a past chat")},
  {id:"more",icon:"Ellipsis",title:()=>tr("更多办公工具","More office tools")},
] as const;
export type Shortcut=typeof shortcuts[number]["id"];
const trigger='[data-testid="message-input-attach-button"]';
const marker='[data-testid="message-input-attachment-menu-item-plugin:paseo-folio/excerpt"]';
const surface='[data-testid="message-input-attachment-menu"],[data-testid="message-input-attachment-menu-content"]';

// Paseo 0.22 exposes attachment sources but not arbitrary actions in +.
// Only extend a menu containing our own registered source, never intercept +.
export function attachMenu(anchor:HTMLElement,theme:PluginHostProps["theme"],files:boolean,
  open:(id:Shortcut)=>void,integrated:(value:boolean)=>void){
 const root=chatRoot(anchor),doc=anchor.ownerDocument;
 const win=doc.defaultView;
 if(!root||!win||root.querySelectorAll(trigger).length!==1)return;
 const button=root.querySelector<HTMLElement>(trigger)!;
 if(!button.hasAttribute("aria-expanded"))return;
 const active=()=>button.getAttribute("aria-expanded")==="true"&&button.clientHeight>0&&
   root.contains(button)&&root.contains(anchor)&&chatRoot(anchor)===root;
 let group:HTMLElement|undefined,timeout=0,frame=0;
 const stop=()=>{watch.disconnect();win.clearTimeout(timeout)};
 function mount(){
   if(!active())return;
   const markers=doc.querySelectorAll<HTMLElement>(marker);
   if(markers.length!==1||doc.querySelectorAll(trigger+'[aria-expanded="true"]').length!==1)return;
   const list=markers[0].parentElement;
   if(!list?.closest(surface)||list.querySelector("[data-folio-shortcuts]"))return;
   stop();
   const {colors:c,fontSize}=theme;
   const box=doc.createElement("div");
   box.dataset.folioShortcuts="";
   box.style.cssText="margin-top:4px;padding-top:4px;border-top:1px solid "+c.border;
   const style=doc.createElement("style");
   style.textContent=`
   [data-folio-shortcuts] button{box-sizing:border-box;width:100%;display:flex;align-items:center;gap:9px;border:none;text-align:start;padding:6px 9px;min-height:${list.closest('[data-menu-surface]')&&(fontSize?.base??14)<17?36:46}px;background:transparent;color:${c.foreground};font:inherit;font-size:${(fontSize?.base??14)}px;line-height:1.4;border-radius:7px;cursor:pointer}
   [data-folio-shortcuts] button:hover,[data-folio-shortcuts] button:focus-visible{background:${c.surface2}}
   [data-folio-shortcuts] svg{flex:none;color:${c.foregroundMuted}}
   `;
   box.append(style);
   for(const item of shortcuts){
     if(!files&&item.id==="file")continue;
     const row=doc.createElement("button");
     row.type="button";row.setAttribute("role","menuitem");
     row.dataset.menuItem="true";row.dataset.menuDisabled="false";
     const icon=anchor.querySelector('[data-testid="folio-icon-'+item.id+'"] svg');
     if(icon)row.append(icon.cloneNode(true));
     row.append(item.title());
     row.onclick=()=>{
       if(!active()||!box.isConnected)return;
       button.click();
       // Let React finish dismissing the native menu before moving focus.
       frame=win!.requestAnimationFrame(()=>{
         if(!root!.contains(button)||!button.clientHeight||chatRoot(anchor)!==root)return;
         if(button.getAttribute("aria-expanded")==="true"){integrated(false);return}
         open(item.id);
       });
     };
     box.append(row);
   }
   list.append(box);group=box;
 }
 const watch=new MutationObserver(mount);
 function update(){
   stop();group?.remove();group=undefined;
   if(!root!.contains(button)){integrated(false);return}
   if(!active())return;
   watch.observe(doc.body,{subtree:true,childList:true});
   timeout=win!.setTimeout(()=>{stop();if(active())integrated(false)},1000);
   mount();
 }
 // If the host swaps out the toolbar, leave the pill available for this mount.
 const replacement=new MutationObserver(()=>{
   if(root.contains(button))return;
   replacement.disconnect();state.disconnect();stop();group?.remove();integrated(false);
 });
 const state=new MutationObserver(update);
 const input=button.closest?.('[data-testid="message-input-root"]');
 if(input)replacement.observe(input,{childList:true,subtree:true});
 state.observe(button,{attributes:true,attributeFilter:["aria-expanded"]});
 integrated(true);update();
 return ()=>{replacement.disconnect();win.cancelAnimationFrame(frame);state.disconnect();stop();group?.remove()};
}
