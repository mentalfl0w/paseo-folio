import {wordTheme} from "../editor-theme.mjs";
import {registerComponents,applyTheme} from "@docen/editor";
import {listZipEntries,readZipEntryData,utf8Text,assertSafeOfficeXml} from "../src/ooxml-package.ts";
import {planWordEdits,inspectWordBody} from "../src/word-copy.ts";
import {textEdits} from "./diff.mjs";
const post=message=>parent.postMessage(message,"*");
const state=document.querySelector("#status"),root=document.querySelector("#root");
const bytes=Uint8Array.from(atob(document.body.dataset.file||""),c=>c.charCodeAt(0));
const proposals=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(document.body.dataset.proposals||""),c=>c.charCodeAt(0))));
const review=proposals.length>0,free=document.body.dataset.mode==="free"&&!review;
let exporting=false,lockedId=null;
let xml,doc,editor,baseline,dirty=false,blocked=false;
// Docen 0.7.0 exposes a status element inside the document's open shadow root.
// Keep its live counts, native zoom bindings and actual proofing language intact.
function styleWordStatus(documentRoot){
 const bar=documentRoot?.querySelector("docen-status-bar")?.shadowRoot;
 if(!bar)return;
 const sheet=document.createElement("style");
 sheet.textContent=`
  :host { --docen-color-accent:${document.body.dataset.theme==="dark"?"#73bc9a":"#19734f"}; font-variant-numeric:tabular-nums; }
  .left { gap:12px; white-space:nowrap; }
  .left .section { display:none; }
  .left .lang-text { font-size:0; }
  .left .lang-text:not(:empty)::after { content:"校对语言"; font-size:12px; }
  .zoom .step { width:24px; height:24px; border:none; border-radius:6px; font-size:16px; }
  .zoom .view-btn { border-radius:6px; }
  .zoom .view-btn[aria-pressed="true"] { background:#25976720; }
  .zoom { flex-shrink:0; }
  .words:hover,.lang-text:hover,.pct:hover { text-decoration:underline; }
  @media (max-width:760px) { .left .lang-text,.zoom .views { display:none; } }
  @media (max-width:490px) { .left .spell-btn[data-state="ok"],.zoom .slider { display:none; } }
  @media (max-width:370px) { .left .words { display:none; } }
 `;
 bar.append(sheet);
 for(const [selector,title] of [
   [".step:first-of-type","缩小"],[".step:last-of-type","放大"],[".slider","缩放比例"],
   [".pct","设置缩放比例"],[".words","字数统计"],[".lang-text","校对语言"],
   [".spell-btn","拼写检查"],["[data-view=reading]","阅读视图"],
   ["[data-view=print]","打印布局"],["[data-view=web]","网页布局"]
 ]){
  const control=bar.querySelector(selector);
  if(!control)continue;
  if(selector!==".pct"&&selector!==".words")control.setAttribute("aria-label",title);
  control.title=title;
  if(control.tagName==="SPAN"){
   control.setAttribute("role","button");
   control.tabIndex=0;
   control.addEventListener("keydown",e=>{
    if(e.key!=="Enter"&&e.key!==" ")return;
    e.preventDefault();e.stopPropagation();control.click();
   });
  }
 }
}
const eligible=e=>{try{planWordEdits(xml,[e]);return true}catch{return false}};
function selection(){
 if(free)return;
 if(!editor||dirty||blocked||review){post({kind:"word-selection",text:"",safe:false});return;}
 const {from,to,empty}=editor.state.selection;
 const text=empty?"":editor.state.doc.textBetween(from,to,"\n","\uFFFC");
 const safe=!!text&&text.length<=1500&&eligible({before:text,after:text+"·"});
 post({kind:"word-selection",text:safe?text:"",safe});
}
function changed(){
 if(!editor||!baseline)return;
 if(free){dirty=JSON.stringify(doc.getJSON())!==JSON.stringify(baseline);post({kind:"word-free-dirty",dirty});return;}
 const result=textEdits(baseline,doc.getJSON());
 dirty=result.edits.length>0;
 blocked=result.blocked||review&&dirty;
 if(!blocked&&dirty){try{planWordEdits(xml,result.edits)}catch{blocked=true;}}
 post({kind:"word-changes",edits:blocked?[]:result.edits,blocked});
 selection();
}
(async()=>{
 try{
  const entries=listZipEntries(bytes);
  const seen=new Set();
  for(const e of entries){
   if(seen.has(e.name)||e.name.includes("\\")||e.name.startsWith("/")||e.name.split("/").some(p=>p==="."||p==="..")||/vbaProject|\/embeddings\/|\/externalLinks\/|_xmlsignatures/i.test(e.name))throw Error("该文件不适合安全编辑");
   seen.add(e.name);
   if(e.name.endsWith(".rels")||e.name==="word/settings.xml"||e.name==="word/document.xml"){
    const part=utf8Text(await readZipEntryData(bytes,e));assertSafeOfficeXml(part);
    if(e.name.endsWith(".rels")&&/TargetMode\s*=\s*["']External["']/i.test(part))throw Error("包含外部关系，返回阅读");
    if(e.name==="word/settings.xml"&&/<(?:[A-Za-z_][\w.-]*:)?documentProtection\b/.test(part))throw Error("包含文档保护");
    if(e.name==="word/document.xml")xml=part;
   }
  }
  if(!xml)throw Error("未找到正文");
  inspectWordBody(xml);
  await registerComponents();applyTheme(document.body.dataset.theme==="dark"?"dark":"light");
  doc=document.createElement("docen-document");
  doc.setAttribute("filename",new TextDecoder().decode(Uint8Array.from(atob(document.body.dataset.name||""),c=>c.charCodeAt(0))));
  doc.setAttribute("lang","zh-CN");doc.setAttribute("zoom","80");
  if(review){doc.setAttribute("editable","false");doc.setAttribute("view","print");}
  document.addEventListener("keydown",e=>{if(e.key==="F12"){e.preventDefault();e.stopImmediatePropagation();post({kind:"word-notice",text:"请使用 Folio 的另存副本。"});}},true);
  for(const event of ["docen:save","docen:save-as","docen:open","docen:new","docen:close","docen:print"]){
   doc.addEventListener(event,e=>{e.preventDefault();post({kind:"word-notice",text:"请使用 Folio 面板的另存副本或返回阅读。"});});
  }
  root.append(doc);
  await customElements.whenDefined("docen-document");
  await new Promise(r=>setTimeout(r,300));
  await doc.openDOCX(bytes);
  editor=doc.getEditor();if(!editor)throw Error("编辑组件未就绪");
  // Fit the actual page on pane resize, respecting a user zoom override.
  let previousWidth=0,automatic=doc.getZoom();
  const fit=()=>{
   const width=root.clientWidth,zoom=doc.getZoom();
   if(width<100||width===previousWidth||zoom!==automatic)return;
   const page=doc.shadowRoot?.querySelector("canvas")||doc.querySelector("canvas");
   const unscaled=(page?.getBoundingClientRect().width||0)*100/zoom||794;
   previousWidth=width;
   const next=Math.max(25,Math.min(80,Math.floor((width-(width<720?28:52))*100/unscaled)));
   if(next!==zoom){doc.setZoom(next);automatic=doc.getZoom();}
  };
  new ResizeObserver(()=>requestAnimationFrame(fit)).observe(root);
  baseline=JSON.parse(JSON.stringify(doc.getJSON()));
  // The upstream autosave switch is not a workspace save. Hide it within
  // the pinned component version; Folio has one explicit save path.
  const chrome=document.createElement("style");chrome.textContent='.autosave-label,[data-event="autosave"]{display:none!important}'+'docen-title-bar{display:none!important}'+(!free?'docen-ribbon{display:none!important}':'');
  doc.shadowRoot?.append(chrome);
  styleWordStatus(doc.shadowRoot);
  const showSelection=wordTheme(doc);
  editor.on("selectionUpdate",()=>{
   const {from,to,empty}=editor.state.selection;
   // Bound text extraction when selecting an entire long document.
   const count=empty?0:to-from>4096?null:Array.from(editor.state.doc.textBetween(from,to,"")).length;
   showSelection(empty?"":count?"已选 "+count+" 个字符":"已选中内容");
  });
  const ribbonStyle=document.createElement("style");
  let overrideRibbon;
  const compact=matchMedia("(max-width:839px)");
  function syncRibbon(){
    const visible=overrideRibbon ?? !compact.matches;
    ribbonStyle.textContent=visible?"":"docen-ribbon{display:none!important}";
    post({kind:"word-free-toolbar-state",visible});
  }
  if(free){
    doc.shadowRoot?.append(ribbonStyle);
    compact.addEventListener("change",syncRibbon);
    syncRibbon();
  }
  doc.addEventListener("docen:change",()=>queueMicrotask(changed));
  editor.on("selectionUpdate",selection);
  if(free)window.addEventListener("message",async e=>{
   const m=e.data;
   if(e.source!==parent||!m||typeof m.id!=="string"||m.id.length>80)return;
   if(m.kind==="word-free-ribbon" && !lockedId && typeof m.visible==="boolean"){
    overrideRibbon=m.visible;syncRibbon();
    return;
   }
   if(m.kind==="word-free-saved" && lockedId===m.id){
    chrome.textContent+="docen-ribbon{display:none!important}";
    return;
   }
   if(m.kind==="word-free-release"&&lockedId===m.id){lockedId=null;doc.inert=false;return;}
   if(m.kind!=="word-free-export"||exporting||lockedId||(!dirty&&m.restored!==true))return;
   exporting=true;lockedId=m.id;
   doc.inert=true;
   try{
    const out=await doc.saveDOCX();
    const b=out instanceof Blob?new Uint8Array(await out.arrayBuffer()):out instanceof Uint8Array?out:new Uint8Array(out);
    if(!b.length||b.length>5*1024*1024)throw Error("导出文件超过 5 MB");
    let raw="";for(let i=0;i<b.length;i+=8192) raw+=String.fromCharCode(...b.subarray(i,i+8192));
    if(lockedId===m.id)post({kind:"word-free-exported",id:m.id,data:btoa(raw)});
   }catch(error){
    if(lockedId===m.id){lockedId=null;doc.inert=false;post({kind:"word-free-export-error",id:m.id,text:String(error?.message??error).slice(0,200)});}
   }
   finally{exporting=false;}
  });
  // Summarize only the original-file-safe edits, never export this model.
  state.hidden=true;root.hidden=false;
  post({kind:"word-ready",eligible:proposals.map(eligible)});
 }catch(e){state.hidden=false;state.textContent=(free?"无法进入自由编辑：":"无法进入保真编辑：")+String(e?.message??e).slice(0,200);post({kind:"word-error",text:state.textContent});}
})();
