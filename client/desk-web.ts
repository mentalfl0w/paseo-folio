// Reversible presentation only. Unknown shell structures retain the native UI.
export function adaptPane(anchor:HTMLElement,foldTabs:boolean,foldChat:boolean){
 const pane=anchor.closest<HTMLElement>('[data-testid^="workspace-pane-"]');
 const split=pane?.closest<HTMLElement>('[data-testid="split-group-child"]');
 const undo:Array<()=>void>=[];
 function mark(el:HTMLElement,rule:string){
  const attr="data-folio-layout-"+Math.random().toString(36).slice(2);
  const style=el.ownerDocument.createElement("style");
  style.textContent="["+attr+"]{"+rule+"}";
  el.setAttribute(attr,"");el.ownerDocument.head.appendChild(style);
  undo.push(()=>{el.removeAttribute(attr);style.remove()});
 }
 const row=pane?.firstElementChild;
 if(foldTabs&&row instanceof HTMLElement&&!row.contains(anchor)&&row.querySelector('[data-testid="workspace-tabs-row"]'))mark(row,"display:none!important");
 let available=false;
 if(split&&split.parentElement?.children.length===3){
  const peers=Array.from(split.parentElement.children) as HTMLElement[];
  const handle=peers.find(n=>n.dataset.testid==="workspace-split-resize-handle");
  const chat=peers.find(n=>n!==split&&n.dataset.testid==="split-group-child"&&n.querySelector('[data-testid="agent-chat-scroll"]'));
  if(handle&&chat){
   available=true;
   if(foldChat){
    mark(handle,"display:none!important");mark(chat,"display:none!important");
    mark(split,"flex:1 1 100%!important;width:100%!important;max-width:none!important");
   }
  }
 }
 return {available,restore:()=>undo.forEach(fn=>fn())};
}
export function spotlight(el:HTMLElement,exit:()=>void){
 if(!el.showPopover)return;
 const sheet=el.ownerDocument.createElement("style");
 sheet.textContent='[data-testid="folio-reading"]:popover-open{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;margin:0!important;padding:0!important;border:none!important;display:flex!important;overflow:hidden!important}';
 const key=(e:KeyboardEvent)=>{if(e.key==="Escape")exit()};
 el.ownerDocument.head.append(sheet);el.setAttribute("popover","manual");el.showPopover();
 el.ownerDocument.addEventListener("keydown",key);
 return ()=>{el.ownerDocument.removeEventListener("keydown",key);if(el.matches(":popover-open"))el.hidePopover();el.removeAttribute("popover");sheet.remove()};
}
