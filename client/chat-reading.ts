import {chatRoot} from "./chat-root";
import {english,tr} from "./lang";
import {excerpt,sourceId} from "../shared/excerpt";
import {quoteDraft} from "./quote";
import {palette} from "./visual";
import type {PluginHostProps} from "@getpaseo/plugin/client";

const input='[data-testid="message-input-root"]';
const scroll='[data-testid="agent-chat-scroll"]';
const assistant='[data-testid="assistant-message"],[data-bctlkind="assistant_message"]';
type Target={addAttachment(input:{sourceId:string;item:NonNullable<ReturnType<typeof excerpt>>}):void;readonly prompt:string;setPrompt(text:string):void;focus(opts?:{selection:{start:number;end:number}}):Promise<void>};

// Bind the visible pane only. Never infer the destination from global focus.
export function reading(anchor:HTMLElement|null,colors:PluginHostProps["theme"]["colors"],target:()=>Target|undefined,running:()=>boolean,ui=14){
  const pane=chatRoot(anchor);
  if(!pane||!anchor)return;
  const doc=pane.ownerDocument,win=doc.defaultView;
  if(!win)return;
  pane.setAttribute("data-folio-chat","");
  const strip=anchor.closest<HTMLElement>('[data-testid="composer-track-scroll"]');
  const resize=strip&&typeof ResizeObserver!=="undefined"?new ResizeObserver(()=>{
    pane.style.setProperty("--folio-strip",strip.offsetHeight?strip.offsetHeight+10+"px":"0px");
  }):undefined;
  if(strip)resize?.observe(strip);
  const v=palette(colors);
  function valid(){
    return pane!.contains(anchor)&&pane!.querySelectorAll(input).length===1&&pane!.querySelectorAll(scroll).length===1;
  }
  const button=doc.createElement("button");
  button.type="button";
  button.textContent=tr("❞  引用追问","❞  Ask about selection");
  button.setAttribute("aria-label",tr("引用追问","Ask about selection"));
  button.style.cssText=`position:fixed;z-index:10001;border:1px solid ${v.line};border-radius:12px;padding:9px 14px;background:${colors.surface0};color:${v.ink};box-shadow:0 3px 16px #0002;cursor:pointer;font:500 ${ui}px/1.45 system-ui`;
  function selected(){
    const sel=doc.getSelection();
    if(!sel||sel.isCollapsed||sel.rangeCount!==1||!valid())return;
    const range=sel.getRangeAt(0);
    const el=range.commonAncestorContainer;
    const block=(el.nodeType===1?el as Element:el.parentElement)?.closest(assistant);
    if(!block||!pane!.contains(block)||!block.closest(scroll))return;
    const text=sel.toString();
    if(!text.trim())return;
    return {range,text,sel,better:block.hasAttribute("data-bctlkind")};
  }
  let frame=0, dismissed=false;
  function refresh(){
    frame=0;
    const selection=dismissed?undefined:selected();
    if(!selection){button.remove();return}
    const rects=selection.range.getClientRects();
    const bounds=pane!.querySelector(scroll)!.getBoundingClientRect();
    const first=Array.from(rects).find(r=>r.width&&r.bottom>bounds.top&&r.top<bounds.bottom);
    if(!first){button.remove();return}
    if(!button.isConnected)doc.body.append(button);
    const left=Math.max(bounds.left+6,Math.min(first.left+(first.width-button.offsetWidth)/2,bounds.right-button.offsetWidth-6));
    const top=first.top-button.offsetHeight-7;
    // Better Paseo already owns the popup above selected text. Put the
    // formatted follow-up next to the draft, away from its plain-copy actions.
    if(selection.better){
      const field=pane!.querySelector(input)!.getBoundingClientRect();
      button.style.left=Math.max(bounds.left+5,field.right-button.offsetWidth-5)+"px";
      button.style.top=(field.top-button.offsetHeight-6)+"px";
      return;
    }
    button.style.left=left+"px";
    const last=rects[rects.length-1]??first;
    const below=Math.min(bounds.bottom-button.offsetHeight-4,last.bottom+7);
    button.style.top=(selection.better||top<bounds.top?below:top)+"px";
  }
  const update=()=>{if(!frame)frame=win.requestAnimationFrame(refresh)};
  const change=()=>{dismissed=false;update()};
  const reposition=()=>{if(button.isConnected)update()};
  const hide=()=>{dismissed=true;button.remove()};
  const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")hide()};
  button.onmousedown=e=>e.preventDefault();
  button.onclick=()=>{
    const match=selected(),composer=target();
    if(!match||!composer)return hide();
    const url=new URL(doc.URL);
    const item=excerpt(match.text,win!.crypto.randomUUID(),url.origin+url.pathname,english());
    if(!item)return;
    try{composer.addAttachment({sourceId,item})}
    catch{composer.setPrompt(quoteDraft(match.text,composer.prompt))}

    hide();
    match.sel.removeAllRanges();
    void composer.focus().catch(()=>{});
  };
  // Paseo owns the scroll offset and virtualized rows. Signal growth only
  // while its own jump button is present and the user is away from the tail.
  const jump='[data-testid="scroll-to-bottom-button"]';
  const clear=()=>pane.removeAttribute("data-folio-new");
  let pending=0;
  const onScroll=()=>{
    const list=pane.querySelector(scroll);
    if(!list||list.scrollHeight-list.clientHeight-list.scrollTop<42||!pane.querySelector(jump))clear();
    reposition();
  };
  const stream=new MutationObserver(records=>{
    if(!pane.querySelector(jump)){clear();return}
    if(!running()||pending||pane.hasAttribute("data-folio-new")||!pane.clientHeight)return;
    const tail=pane.querySelector(scroll)?.querySelectorAll(assistant);
    const last=tail?.[tail.length-1];
    if(!last)return;
    if(!records.some(r=>{
      const el=r.target.nodeType===1?r.target as Element:r.target.parentElement;
      return el?.closest(assistant)===last&&(r.type==="characterData"||Array.from(r.addedNodes).some(n=>n.textContent?.trim()));
    }))return;
    pending=win.requestAnimationFrame(()=>{
      pending=0;
      const list=pane.querySelector(scroll);
      if(list&&valid()&&pane.querySelector(jump)&&list.scrollHeight-list.clientHeight-list.scrollTop>42)
        pane.setAttribute("data-folio-new","");
    });
  });
  stream.observe(pane.querySelector(scroll)??pane,{subtree:true,childList:true,characterData:true});
  doc.addEventListener("selectionchange",change);
  win.addEventListener("keydown",escape,true);
  pane.addEventListener("scroll",onScroll,true);
  win.addEventListener("resize",reposition);
  return ()=>{
    resize?.disconnect();pane.style.removeProperty("--folio-strip");
    stream.disconnect();pane.removeAttribute("data-folio-chat");clear();win.cancelAnimationFrame(pending);
    win.cancelAnimationFrame(frame);
    doc.removeEventListener("selectionchange",change);
    win.removeEventListener("keydown",escape,true);
    pane.removeEventListener("scroll",onScroll,true);
    win.removeEventListener("resize",reposition);
    hide();
  };
}

// Capture a visible paragraph before reflow, then correct its position once.
// Never override a manual scroll or the host's normal bottom following.
export function keepParagraph(anchor:HTMLElement|null){
  const pane=chatRoot(anchor);
  const list=pane?.querySelector<HTMLElement>(scroll);
  if(!list||list.scrollHeight-list.scrollTop-list.clientHeight<60)return;
  const bounds=list.getBoundingClientRect();
  const y=bounds.top+bounds.height*.33;
  const start=list.scrollTop;
  const blocks=list.querySelectorAll<HTMLElement>('[data-testid="assistant-message"] p,[data-bctlkind="assistant_message"] [data-bcblock] > div[dir="auto"]');
  const block=Array.from(blocks).find(el=>{const rect=el.getBoundingClientRect();return rect.bottom>=y&&rect.top<bounds.bottom});
  if(!block)return;
  const top=block.getBoundingClientRect().top;
  return ()=>{
    if(!list.isConnected||!list.contains(block)||Math.abs(start-list.scrollTop)>2)return;
    const delta=block.getBoundingClientRect().top-top;
    if(Math.abs(delta)>1)list.scrollTop+=delta;
  };
}
