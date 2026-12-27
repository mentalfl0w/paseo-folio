import {chatRoot} from "./chat-root";
import {tr} from "./lang";

// Paseo 0.22 exposes only a plugin's own references through useComposers.
// Keep native upload and removal intact. Add preview only to disabled file
// buttons for files actually selected in this tab, never infer a disk path.
export function chatAttachments(anchor:HTMLElement,open:(files:File[],index:number)=>void){
 const root=chatRoot(anchor);
 if(!root)return;
 const doc=root.ownerDocument;
 const input=root.querySelector<HTMLElement>('[data-testid="message-input-root"]');
 if(!input)return;
 const files=new Map<string,File|null>();
 const bound=new Map<HTMLButtonElement,()=>void>();
 let portal:HTMLElement|undefined;
 const old=new WeakSet<Element>();
 const draft='[data-testid="composer-file-attachment-pill"] button:first-child';
 const sent='[data-testid="user-message"] [data-testid="attachment-line"] button:has(svg.lucide-file-text)';
 const selector=draft+','+sent;
 for(const b of root.querySelectorAll(selector))old.add(b);
 function refresh(){
   for(const [b,cleanup] of bound)if((!root!.contains(b)&&!(portal?.isConnected&&portal.contains(b)))||!files.get(b.getAttribute("aria-label")??"")){cleanup();bound.delete(b)}
   if(!files.size)return;
   const buttons=Array.from(root!.querySelectorAll<HTMLButtonElement>(selector));
   if(portal?.isConnected)buttons.push(...portal.querySelectorAll<HTMLButtonElement>("button:has(svg.lucide-file-text)"));
   for(const b of buttons){
     if(old.has(b)||!b.disabled||bound.has(b))continue;
     const name=b.getAttribute("aria-label");
     if(!name)continue;
     const file=files.get(name);
     if(!file)continue;
     const action=(e:MouseEvent)=>{
       if((!root!.contains(b)&&!(portal?.isConnected&&portal.contains(b)))||files.get(name)!==file)return;
       e.preventDefault();e.stopPropagation();
       const group=b.closest('[data-testid="attachment-list"],[data-testid="attachment-line"]');
       const items=Array.from(group?.querySelectorAll("button")??[]).flatMap(btn=>{
         const value=files.get(btn.getAttribute("aria-label")??"");
         return value&&bound.has(btn)?[value]:[];
       });
       if(items.includes(file))open(items,items.indexOf(file));else open([file],0);
     };
     const attrs=["disabled","aria-disabled","tabindex","title","style"].map(k=>[k,b.getAttribute(k)] as const);
     b.disabled=false;b.tabIndex=0;b.removeAttribute("aria-disabled");
     b.title=tr("预览 ","Preview ")+name;
     b.style.setProperty("pointer-events","auto","important");
     b.style.setProperty("cursor","pointer","important");
     b.addEventListener("click",action,true);
     bound.set(b,()=>{
       b.removeEventListener("click",action,true);
       for(const [k,v] of attrs)if(v===null)b.removeAttribute(k);else b.setAttribute(k,v);
     });
   }
 }
 function remember(list:FileList|null){
   if(!list||!root!.contains(anchor))return;
   for(const f of Array.from(list)){
     if(f.type.startsWith("image/"))continue;
     if(files.size>=48&&!files.has(f.name))continue;
     // Never open a different attachment with an identical display name.
     if(files.get(f.name)!==f)files.set(f.name,files.has(f.name)?null:f);
   }
   refresh();
 }
 function drop(e:DragEvent){remember(e.dataTransfer?.files??null)}
 // Listen for just the input created by a click on this pane's native Upload file item.
 function picker(e:MouseEvent){
   const item=(e.target as Element)?.closest?.('[data-testid="message-input-attachment-menu-item-file"]');
   if(!item||!input!.querySelector('[data-testid="message-input-attach-button"][aria-expanded="true"]'))return;
   const onClick=(event:MouseEvent)=>{
     const el=event.target;
     if(el instanceof HTMLInputElement&&el.type==="file"&&el.parentElement===doc.body){
       el.addEventListener("change",()=>remember(el.files),{once:true});
     }
   };
   doc.addEventListener("click",onClick,true);
   setTimeout(()=>doc.removeEventListener("click",onClick,true),0);
 }
 // CompactAttachments renders its list in a portal, outside the chat root.
 // Associate only the next list opened by a summary inside this chat.
 const listWatch=new MutationObserver(refresh);
 let frame=0;
 function summary(event:MouseEvent){
   const trigger=(event.target as Element)?.closest?.('[data-testid="attachment-summary"]');
   if(!trigger||!files.size||doc.querySelector('[data-testid="attachment-list"]'))return;
   const win=doc.defaultView;
   if(!win)return;
   let tries=0;
   function find(){
     if(!trigger?.isConnected||!root!.contains(trigger))return;
     const lists=doc.querySelectorAll<HTMLElement>('[data-testid="attachment-list"]');
     if(!lists.length&&++tries<12){frame=win!.requestAnimationFrame(find);return}
     if(lists.length!==1)return;
     listWatch.disconnect();portal=lists[0];
     listWatch.observe(portal,{childList:true,subtree:true});
     refresh();
   }
   frame=win.requestAnimationFrame(find);
 }
 root.addEventListener("click",summary,true);
 // Streamed reply text changes frequently. Only rescan when a chip or a
 // containing tray enters or leaves this pane.
 const watch=new MutationObserver(changes=>{
   if(!files.size)return;
   const match='[data-testid="attachment-line"],[data-testid="composer-file-attachment-pill"],button[aria-label]';
   for(const change of changes)for(const node of [...change.addedNodes,...change.removedNodes]){
     if(node instanceof Element&&(node.matches(match)||node.querySelector(match)))return refresh();
   }
 });
 watch.observe(root,{childList:true,subtree:true});
 root.addEventListener("drop",drop,true);
 doc.addEventListener("click",picker,true);
 return ()=>{
   root.removeEventListener("click",summary,true);
   doc.defaultView?.cancelAnimationFrame(frame);listWatch.disconnect();
   watch.disconnect();root.removeEventListener("drop",drop,true);doc.removeEventListener("click",picker,true);
   for(const cleanup of bound.values())cleanup();
   files.clear();
 };
}
