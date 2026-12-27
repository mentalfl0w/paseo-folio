import {chatRoot} from "./chat-root";
import {formatSize,groupFiles} from "./attachment-layout";
import {tr} from "./lang";

// Paseo 0.22 exposes only a plugin's own references through useComposers.
// Keep native upload and removal intact. Add preview only to local draft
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
 const image='[data-testid="composer-image-attachment-pill"]';
 const selector='[data-testid="composer-file-attachment-pill"] button:first-child,'+image+' button:first-child';
 function label(b:HTMLButtonElement){
   return b.closest(image)?b.querySelector('[dir="auto"]')?.textContent:b.getAttribute("aria-label");
 }
 // Paseo supplies its own summary on overflow. Only fold an inline tray
 // consisting entirely of files, never a mixed plugin or reference tray.
 const toggle=doc.createElement("button");
 toggle.type="button";toggle.dataset.folioFoldFiles="";
 let line:HTMLElement|undefined;
 function release(){
   toggle.remove();
   if(line){delete line.dataset.folioCollapsed;line.inert=false;line=undefined}
 }
 function fold(collapsed:boolean){
   if(!line)return;
   line.dataset.folioCollapsed=String(collapsed);
   line.inert=collapsed;
   toggle.setAttribute("aria-expanded",String(!collapsed));
 }
 toggle.onclick=()=>fold(toggle.getAttribute("aria-expanded")==="true");
 function layout(){
   const next=input!.querySelector<HTMLElement>('[data-testid="composer-attachment-tray"] [data-testid="attachment-line"]');
   const count=next?.querySelectorAll(selector).length??0;
   if(!next||!groupFiles(count,input!.clientWidth<560)||next.querySelectorAll("button").length!==count*2){
     if(line)release();
     return;
   }
   const label=count+tr(" 个附件"," attachments");
   if(toggle.textContent!==label)toggle.textContent=label;
   if(line===next)return;
   release();line=next;next.before(toggle);fold(true);
 }
 const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(layout):undefined;
 resize?.observe(input);
 layout();
 let hadTray=false;
 for(const b of root.querySelectorAll(selector))old.add(b);
 function refresh(){
   layout();
   const tray=!!input!.querySelector('[data-testid="composer-attachment-tray"]');
   if(!tray&&hadTray)files.clear();
   hadTray=tray;
   for(const [b,cleanup] of bound)if((!root!.contains(b)&&!(portal?.isConnected&&portal.contains(b)))||!files.get(label(b)??"")){cleanup();bound.delete(b)}
   if(!files.size)return;
   const buttons=Array.from(root!.querySelectorAll<HTMLButtonElement>(selector));
   if(portal?.isConnected)buttons.push(...portal.querySelectorAll<HTMLButtonElement>(selector));
   for(const b of buttons){
     if(old.has(b)||(!b.disabled&&!b.closest(image))||bound.has(b))continue;
     const name=label(b);
     if(!name)continue;
     const file=files.get(name);
     if(!file)continue;
     const action=(e:MouseEvent)=>{
       if((!root!.contains(b)&&!(portal?.isConnected&&portal.contains(b)))||files.get(name)!==file)return;
       e.preventDefault();e.stopPropagation();
       const group=b.closest('[data-testid="attachment-list"],[data-testid="attachment-line"]');
       const items=Array.from(group?.querySelectorAll("button")??[]).flatMap(btn=>{
         const value=files.get(label(btn)??"");
         return value&&bound.has(btn)?[value]:[];
       });
       if(items.includes(file))open(items,items.indexOf(file));else open([file],0);
     };
     const attrs=["disabled","aria-disabled","tabindex","title","style"].map(k=>[k,b.getAttribute(k)] as const);
     const detail=b.querySelectorAll<HTMLElement>('[dir="auto"]')[1];
     if(detail)detail.dataset.folioSize=formatSize(file.size);
     b.disabled=false;b.tabIndex=0;b.removeAttribute("aria-disabled");
     b.title=tr("预览 ","Preview ")+name;
     b.style.setProperty("pointer-events","auto","important");
     b.style.setProperty("cursor","pointer","important");
     b.addEventListener("click",action,true);
     bound.set(b,()=>{
       if(detail)delete detail.dataset.folioSize;
       b.removeEventListener("click",action,true);
       for(const [k,v] of attrs)if(v===null)b.removeAttribute(k);else b.setAttribute(k,v);
     });
   }
 }
 function remember(list:FileList|null){
   if(!list||!root!.contains(anchor))return;
   for(const f of Array.from(list)){

     if(files.size>=48&&!files.has(f.name))continue;
     // Never open a different attachment with an identical display name.
     if(files.get(f.name)!==f)files.set(f.name,files.has(f.name)?null:f);
   }
   refresh();
 }
 function paste(e:ClipboardEvent){
   if(e.clipboardData?.files.length)remember(e.clipboardData.files);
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
   if(!trigger||!input!.contains(trigger)||doc.querySelector('[data-testid="attachment-list"]'))return;
   const win=doc.defaultView;
   if(!win)return;
   let tries=0;
   function find(){
     if(!trigger?.isConnected||!root!.contains(trigger))return;
     const lists=doc.querySelectorAll<HTMLElement>('[data-testid="attachment-list"]');
     if(!lists.length&&++tries<12){frame=win!.requestAnimationFrame(find);return}
     if(lists.length!==1)return;
     listWatch.disconnect();if(portal)delete portal.dataset.folioList;
     portal=lists[0];portal.dataset.folioList="";
     listWatch.observe(portal,{childList:true,subtree:true});
     refresh();
   }
   frame=win.requestAnimationFrame(find);
 }
 root.addEventListener("click",summary,true);
 // Streamed reply text changes frequently. Only rescan when a chip or a
 // containing tray enters or leaves this pane.
 const watch=new MutationObserver(changes=>{
   const match='[data-testid="attachment-line"],[data-testid="composer-file-attachment-pill"],button[aria-label]';
   for(const change of changes)for(const node of [...change.addedNodes,...change.removedNodes]){
     if(node instanceof Element&&(node.matches(match)||node.querySelector(match)))return refresh();
   }
 });
 watch.observe(input,{childList:true,subtree:true});
 input.addEventListener("paste",paste,true);
 root.addEventListener("drop",drop,true);
 doc.addEventListener("click",picker,true);
 return ()=>{
   root.removeEventListener("click",summary,true);
   doc.defaultView?.cancelAnimationFrame(frame);listWatch.disconnect();
   if(portal)delete portal.dataset.folioList;
   input!.removeEventListener("paste",paste,true);
   watch.disconnect();resize?.disconnect();release();root.removeEventListener("drop",drop,true);doc.removeEventListener("click",picker,true);
   for(const cleanup of bound.values())cleanup();
   files.clear();
 };
}
