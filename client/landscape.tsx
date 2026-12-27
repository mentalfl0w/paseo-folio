import {tr} from "./lang";
import {uiSize} from "./visual";
import React from "react";
import {Text,View} from "react-native";
import type {PluginScreenProps} from "@getpaseo/plugin/client";
import {palette} from "./visual";

// A static vector header. All labels and controls remain native, selectable UI.
const trees=(x:number,y:number,n:number,scale:number,color:string)=>
 Array.from({length:n},(_,i)=>{
  const h=(.4+Math.abs(Math.sin(i*13+2))*.6)*scale;
  return '<path transform="translate('+(x+10*i)+' '+(y-0.68*i)+') scale('+h+')" fill="'+color+'" d="M0 0v-4h-8l5-9h-3l4-9h-2l4-13 4 13H2l5 9H3l6 9H1v4Z"/>';
 }).join("");
const art=encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 210" width="840" height="210" preserveAspectRatio="xMidYMid meet">
<defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#e1efeb"/><stop offset=".73" stop-color="#fdf3dd"/></linearGradient>
 <linearGradient id="mist"><stop stop-color="#eff4ec"/><stop offset=".3" stop-color="#eff4ec" stop-opacity=".94"/><stop offset=".66" stop-color="#eff4ec" stop-opacity="0"/></linearGradient>
 <linearGradient id="lake" x2="0" y2="1"><stop stop-color="#deeadc"/><stop offset="1" stop-color="#9ac7be"/></linearGradient>
</defs>
<path fill="url(#sky)" d="M0 0H840V210H0Z"/>
<circle fill="#f5b37e" cx="627" cy="79" r="36"/>
<path fill="#fffaf0" opacity=".72" d="M401 61h155q-25-1-48-8t-41 1zm253 12h127q-31-10-58-5z"/>
<path fill="#c5d8ca" d="M0 103L380 68l57 18 49-12 36 16 33 2 44 17 27-5 49 8 32-14 65-16 68 6v76H0Z"/>
<path fill="#94b9ae" d="M0 111L330 65Q382 77 441 98T560 119L665 144H0ZM582 136l83-25 57-28 30 3 56-28 32-8v95Z"/>
<path fill="#63968b" d="M0 135L296 96l97 6 70 19 74 6 41 18H0ZM642 149l63-25 32-2 103-46v80Z"/>
<path fill="url(#lake)" d="M0 139h840v71H0Z"/>
<path stroke="#fff8dc" stroke-width="2" d="M590 144h64m-42 5h59m-78 6h39m-24 6h50m-86 7h42m-83 10h35m-49-27h53m116-9h41"/>
<path fill="#467d70" d="M0 116l400 10q76 15 112 35l-98 16L0 180ZM670 159l55-13 72-34 43-2v61Z"/>
${trees(772,128,8,1.28,"#467d70")}
<path fill="#23594e" d="M560 210q64-31 145-38l78-20 57-8v66Z"/>
${trees(734,166,12,1.7,"#23594e")}
<path fill="#183f39" d="M682 210q60-28 158-38v38Z"/>
${trees(802,182,5,2.6,"#183f39")}
<path fill="url(#mist)" d="M0 0h840v210H0Z"/>
<g fill="none" stroke="#395f55" stroke-linecap="round" stroke-width="1.6"><path d="M525 51q6-1 9 4 1-6 7-8m14-12q4 0 7 3 2-5 7-6m-13 31q4-1 7 3 1-5 5-6"/></g>
</svg>`);
const night=art.replace(/%23([A-Fa-f0-9]{6})/g,(color,hex)=>"%23"+(({
 "e1efeb":"152832","fdf3dd":"41605f","eff4ec":"1b2121","deeadc":"365e60","9ac7be":"234643","f5b37e":"ffdfa5","fffaf0":"728e8a","fff8dc":"ffebbf","395f55":"b2d2cc","183f39":"112c29","23594e":"193a37","467d70":"24514e","63968b":"356761"
} as Record<string,string>)[hex]??hex));
// Paseo 0.22.4 has no screen header option. Only blend the adjacent
// desktop header on this route. Keep the host controls and drag region.
const header=':has(> [data-testid="plugin-surface-body"] [data-testid="folio-writing-root"]) > :has([data-testid="plugin-surface-title"]):has(+ [data-testid="plugin-surface-body"])';
const chrome=`
 ${header}{position:absolute!important;top:0;left:0;right:0;z-index:5;pointer-events:none!important}
 ${header},${header} :has([data-testid="plugin-surface-title"]){background:transparent!important;border-bottom-width:0!important;box-shadow:none!important}
 ${header} [data-testid="plugin-surface-title"]{display:none!important}
 ${header} :is(button,[role="button"],[data-testid="plugin-surface-close"]){pointer-events:auto!important}
`;
export function SectionChrome(){
 return typeof document!=="undefined"?React.createElement("style",null,chrome.replaceAll("folio-writing-root","folio-section-root")):null;
}
export function Landscape({small,theme,folder}:{folder?:string;small:boolean;theme:PluginScreenProps["theme"]}){
 const v=palette(theme.colors);
 return <View style={{minHeight:small?108:136,justifyContent:"center",paddingHorizontal:small?4:10,gap:10}}>
  {typeof document!=="undefined"&&React.createElement("style",null,chrome)}
  {typeof document!=="undefined"&&React.createElement("img",{alt:"",src:"data:image/svg+xml;charset=utf-8,"+(v.light?art:night),style:{position:"absolute",opacity:small?.36:v.light?1:.95,right:0,bottom:0,width:small?"57%":"64%",height:"100%",objectFit:"cover",objectPosition:"76% 50%",maskImage:"radial-gradient(ellipse 59% 54% at 64% 50%,black 42%,transparent 98%)",pointerEvents:"none"}})}
  <Text accessibilityRole="header" style={{fontWeight:"600",fontSize:uiSize(theme,small?23:26),color:v.ink,maxWidth:small?"86%":"65%",letterSpacing:-.4}}>{tr("今天想做什么？","What’s on your mind?")}</Text>
  <Text numberOfLines={1} style={{maxWidth:small?"100%":"63%",fontSize:uiSize(theme,14),color:v.muted}}>{folder?tr("当前文件夹  /  ","Workspace  /  ")+folder:tr("选择文件夹，开始对话","Choose a folder to get started")}</Text>
 </View>
}
