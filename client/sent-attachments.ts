import {chatRoot} from "./chat-root";
import {tr} from "./lang";
import type {HistoryGroup} from "../shared/attachment";

// Only decorate messages with an exact Paseo message ID in this pane.
// History rows can be virtualized or recycled while the user scrolls.
export function sentAttachments(anchor:HTMLElement,groups:HistoryGroup[],open:(group:HistoryGroup,index:number)=>void){
 const root=chatRoot(anchor)?.querySelector<HTMLElement>('[data-testid="agent-chat-scroll"]');
 if(!root||!groups.length)return;
 const byId=new Map(groups.map(g=>[g.messageId,g]));
 const added=new Map<HTMLElement,HTMLElement>();
 const selector='[data-message-id]';
 function sync(){
   for(const [row,bar] of added){
     if(!root!.contains(row)||row.dataset.messageId!==bar.dataset.folioSent||!row.contains(bar)){
       bar.remove();added.delete(row);
     }
   }
   for(const row of root!.querySelectorAll<HTMLElement>(selector)){
     const group=byId.get(row.dataset.messageId??"");
     if(!group||added.has(row))continue;
     const message=row.querySelector<HTMLElement>('[data-testid="user-message"]');
     if(!message)continue;
     const bar=row.ownerDocument.createElement("div");
     bar.dataset.folioSent=group.messageId;
     const title=tr("预览 ","Preview ");
     const native=message.querySelector('[data-testid="attachment-line"]');
     const images=new Set(Array.from(native?.querySelectorAll<HTMLButtonElement>("button:has(img)")??[],b=>b.innerText.split("\n")[0]));
     group.files.forEach((file,index)=>{
       if(images.has(file.fileName))return;
       const button=row.ownerDocument.createElement("button");
       button.type="button";button.textContent=file.fileName;
       button.title=title+file.fileName;button.setAttribute("aria-label",button.title);
       button.onclick=()=>open(group,index);
       bar.append(button);
     });
     if(!bar.childElementCount)continue;
     message.after(bar);added.set(row,bar);
   }
 }
 const observer=new MutationObserver(changes=>{
   for(const change of changes){
     if(change.type==="attributes")return sync();
     for(const n of [...change.addedNodes,...change.removedNodes]){
       if(n instanceof Element&&(n.matches(selector+', [data-testid="user-message"]')||n.querySelector(selector)))return sync();
     }
   }
 });
 observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["data-message-id"]});
 sync();
 return ()=>{observer.disconnect();for(const bar of added.values())bar.remove()};
}
