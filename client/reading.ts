import type {HtmlFrameHandle} from "@getpaseo/plugin/client/ui";
import {useRef,useState,useMemo,useEffect} from "react";
import type {PluginFilePanelProps} from "@getpaseo/plugin/client";
type Position={y:number;ratio:number;index:number;paragraph?:number;offset?:number};
function parse(x:unknown):Position|undefined{
 const p=x as Position;
 if(p&&Number.isFinite(p.y)&&p.y>=0&&p.y<=1e8&&Number.isFinite(p.ratio)&&p.ratio>=0&&p.ratio<=1&&Number.isInteger(p.index)&&p.index>=0&&p.index<10000)
   return {y:p.y,ratio:p.ratio,index:p.index,...(Number.isInteger(p.paragraph)&&p.paragraph!>=0&&p.paragraph!<200000&&Number.isFinite(p.offset)&&Math.abs(p.offset!)<3000?{paragraph:p.paragraph,offset:p.offset}:{})};
}
// Keep the frame HTML stable across tab state writes. Never store text or file bytes.
export function useReading({host,workspaceId,tab,file,theme}:Pick<PluginFilePanelProps,"host"|"workspaceId"|"file"|"tab"|"theme">){
 const key=JSON.stringify([host.id,workspaceId,file.path,file.size,file.modifiedAt]);
 const frame=useRef<HtmlFrameHandle>(null),exit=useRef<(()=>void)|undefined>(undefined);
 const initial=Math.max(100,Math.min(160,Math.round((theme.fontSize?.content??15)/15*10)*10));
 const [scale,setScale]=useState(initial);
 const factor=useRef(initial);
 // Paseo keeps readers mounted while the user changes Appearance.
 useEffect(()=>{
   factor.current=initial;
   setScale(initial);
   frame.current?.postMessage({kind:"folio-zoom",scale:initial});
 },[initial]);
 const base=useMemo(()=>{
  let start:Position|undefined;
  const local="folio.position.v1."+key;
  try{start=parse(JSON.parse(localStorage.getItem(local)??"null"))}catch{}
  const state=tab.state as {folioRead?:{key:string;pos:Position}}|undefined;
  if(!start&&state?.folioRead?.key===key)start=parse(state.folioRead.pos);
  const receive=(message:unknown)=>{
   const kind=(message as any)?.kind;
   if(kind==="folio-ready")frame.current?.postMessage({kind:"folio-zoom",scale:factor.current});
   if(kind==="folio-exit")exit.current?.();
   if(kind!=="folio-position")return;
   const pos=parse(message);if(!pos)return;
   try{localStorage.setItem(local,JSON.stringify(pos))}catch{}
   if(tab.state==null||state?.folioRead)try{tab.setState({folioRead:{key,pos}})}catch{}
  };
  return {receive,script:bridge(start)};
 },[key,tab.id]);
 return useMemo(()=>({...base,frame,scale,
  restoreChat(){exit.current?.()},
  onExit(fn:()=>void){exit.current=fn;return ()=>{exit.current=undefined}},
  zoomBy(delta:number){
   const next=delta?Math.max(60,Math.min(200,factor.current+delta)):initial;
   factor.current=next;setScale(next);frame.current?.postMessage({kind:"folio-zoom",scale:next});
  }
 }),[base,scale,initial]);
}
function bridge(start?:Position){
 return `<script>(()=>{
 let scale=100;
 let nodes;
 const rows=()=>nodes?.length&&nodes[0].isConnected?nodes:(nodes=document.querySelectorAll("main article p"));
 function locate(){
   const list=rows();
   if(!list.length||!scrollY)return {};
   let lo=0,hi=list.length-1;
   while(lo<hi){
    const mid=(lo+hi)>>1;
    if(list[mid].getBoundingClientRect().bottom<=0)lo=mid+1;else hi=mid;
   }
   return {paragraph:lo,offset:list[lo].getBoundingClientRect().top};
 }
 function jump(pos,fallback){
   const node=pos.paragraph!=null&&rows()[pos.paragraph];
   scrollTo(0,node?scrollY+node.getBoundingClientRect().top-pos.offset:fallback);
 }
 addEventListener("message",e=>{
  const n=e.data?.scale;
  if(e.data?.kind!=="folio-zoom"||!Number.isInteger(n)||n<60||n>200||n===scale)return;
  const pos=locate(),ratio=scrollY/(height()||1);scale=n;
  document.body.style.zoom=String(scale/100);
  document.body.style.width=scale===100||document.querySelector("main[data-mode=read]")?"":"100vw";
  document.body.style.marginInline="auto";
  requestAnimationFrame(()=>jump(pos,ratio*height()));
 });
 addEventListener("keydown",e=>{if(e.key==="Escape")parent.postMessage({kind:"folio-exit"},"*")});
 parent.postMessage({kind:"folio-ready"},"*");
 const prior=${JSON.stringify(start??null)};
 const tabs=()=>Array.from(document.querySelectorAll('.slide-thumb,body[data-kind=sheet] nav button,body[data-kind=xlsx] nav button:not(:has(svg))'));
 const active=()=>Number(document.querySelector("nav")?.dataset.index)||Math.max(0,tabs().findIndex(n=>n.classList.contains('current')));
 const height=()=>Math.max(0,document.documentElement.scrollHeight-innerHeight,document.body.scrollHeight-innerHeight);
 let pending=!!prior,timer,attempts=0,selected=false;
 // Resize reflows the whole document before the frame receives its resize event.
 // Keep the last stable paragraph, including during a continuous split-pane drag.
 let anchor,resizeTimer,width=innerWidth;
 addEventListener("resize",()=>{
   if(!innerWidth||width===innerWidth)return;
   width=innerWidth;
   if(pending||anchor?.paragraph==null||!document.querySelector("main[data-mode=read]"))return;
   clearTimeout(timer);clearTimeout(resizeTimer);
   jump(anchor,scrollY);
   resizeTimer=setTimeout(()=>{resizeTimer=undefined;save()},140);
 });
 function save(){
   if(pending||!innerHeight||resizeTimer||!innerWidth)return;
   anchor=locate();
   parent.postMessage({kind:'folio-position',y:Math.max(0,scrollY),ratio:Math.min(1,Math.max(0,scrollY/(height()||1))),index:active(),...anchor},'*');
 }
 function changed(){clearTimeout(timer);timer=setTimeout(save,100)}
 addEventListener('scroll',changed,{passive:true});
 addEventListener('click',changed);
 addEventListener("folio-page",changed);
 addEventListener('pagehide',save);
 for(const event of ['folio-navigate','wheel','touchstart','pointerdown','keydown'])addEventListener(event,()=>{pending=false},{once:true});
 function restore(){
  if(!pending||++attempts>100){pending=false;return}
  if(!selected&&prior.index&&document.querySelector("nav[data-index]")){selected=true;dispatchEvent(new CustomEvent("folio-resume",{detail:prior.index}));return setTimeout(restore,120)}
  if(!selected&&prior.index&&tabs()[prior.index]){
    selected=true;tabs()[prior.index].click();return setTimeout(restore,90);
  }
  const h=height();
  const anchored=prior.paragraph!=null&&rows()[prior.paragraph]?.getBoundingClientRect().height>0;
  if(innerHeight&&(anchored||(!prior.index||selected)&&(!prior.y||h>=prior.y)||attempts>45&&h)){
    const y=Math.abs(prior.ratio*h-prior.y)<24?prior.y:prior.ratio*h;
    if(prior.paragraph!=null&&!rows()[prior.paragraph]&&attempts<60)return setTimeout(restore,100);
    jump(prior,y);pending=false;anchor=locate();return;
  }
  setTimeout(restore,100);
 }
 setTimeout(restore,150);
})();</script>`;
}
