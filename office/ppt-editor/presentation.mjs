import {gridTheme} from "../editor-theme.mjs";
import {PptxEditor} from "@meshesha/pptxjs";
import {inspectFreePresentation} from "../src/free-presentation.ts";
const grid=document.querySelector("#grid"),status=document.querySelector("#status");
const bytes=Uint8Array.from(atob(document.body.dataset.file),x=>x.charCodeAt(0));
const position=gridTheme("presentation");
const publish=m=>parent.postMessage(m,"*"),notice=v=>status.textContent=v;
let editor,ready=false,dirty=false,locked=null,exporting=false;
const translations={
 "Undo (Ctrl+Z)":"撤销 (Ctrl+Z)","Redo (Ctrl+Y)":"重做 (Ctrl+Y)","Add text box":"添加文本框","Add shape":"添加形状","Add picture":"添加图片","Bold (Ctrl+B)":"粗体 (Ctrl+B)","Italic (Ctrl+I)":"斜体 (Ctrl+I)","Underline (Ctrl+U)":"下划线 (Ctrl+U)","Font size":"字号","Font size (pt)":"字号 (pt)","Text colour":"文字颜色","Alignment":"段落对齐","Fill colour":"填充颜色","No fill":"无填充","Bring to front":"置于顶层","Send to back":"置于底层","Duplicate (Ctrl+D)":"复制对象 (Ctrl+D)","Delete (Del)":"删除对象 (Del)","New slide":"新增幻灯片","Duplicate slide":"复制幻灯片","Move slide up":"上移幻灯片","Move slide down":"下移幻灯片","Delete slide":"删除幻灯片","First slide":"第一页","Previous slide":"上一页","Next slide":"下一页","Last slide":"最后一页","Play":"播放","Fullscreen":"全屏","Shape text":"文本框内容","Shape…":"形状…","Align…":"对齐…","Left":"左对齐","Center":"居中","Right":"右对齐","Justify":"两端对齐","Slide":"幻灯片","Fill":"填充","Rectangle":"矩形","Rounded rectangle":"圆角矩形","Ellipse":"椭圆","Triangle":"三角形","Diamond":"菱形","Line":"直线","Arrow":"箭头"
};
function polish(){
 for(const e of grid.querySelectorAll("[title],[aria-label],option,.pptxjs-tb-label")){
  for(const a of ["title","aria-label"]){const v=e.getAttribute(a);if(translations[v])e.setAttribute(a,translations[v]);}
  if((e.tagName==="OPTION"||e.classList.contains("pptxjs-tb-label"))&&translations[e.textContent])e.textContent=translations[e.textContent];
 }
 // Keep the native command, shortcut, accessible name and disabled state.
 const labels={"添加文本框":"文本框","添加图片":"图片","置于顶层":"置顶","置于底层":"置底","复制对象 (Ctrl+D)":"复制","删除对象 (Del)":"删除","新增幻灯片":"新增","复制幻灯片":"复制页","上移幻灯片":"上移","下移幻灯片":"下移","删除幻灯片":"删页"};
 for(const button of grid.querySelectorAll(".pptxjs-tb-btn")){
  const label=labels[button.getAttribute("aria-label")];
  if(label&&button.childElementCount===0&&button.textContent!==label)button.textContent=label;
 }
 // No second, untracked download or hidden-slide path inside the embedded editor.
 for(const e of grid.querySelectorAll('button[aria-label="Download .pptx"],button[aria-label="Download .odp"],button[aria-label="Hide / show slide"],button[aria-label="Fullscreen"],button[aria-label="全屏"]'))e.hidden=true;
 for(const e of grid.querySelectorAll('input[type="file"]'))e.accept="image/png,image/jpeg";
 // In upstream thumbnail clones child transforms are scaled by the stage;
 // keep the cloned full-slide width rather than the inherited viewport width.
 for(const f of grid.querySelectorAll(".pptxjs-thumb-frame")){f.classList.add("pptxjs");const child=f.firstElementChild;if(child&&editor?.viewer?.result){child.style.width=editor.viewer.result.width+"px";child.style.height=editor.viewer.result.height+"px";}}
}
function edited(){dirty=true;notice("有未保存改动 · 双击文本框编辑");publish({kind:"presentation-free-dirty",dirty:true});requestAnimationFrame(polish);}
document.addEventListener("click",e=>{if(e.target?.closest?.("a")){e.preventDefault();e.stopPropagation();}},true);
window.addEventListener("message",async e=>{
 const m=e.data;if(e.source!==parent||!m||typeof m.id!=="string"||m.id.length>80)return;
 if(m.kind==="presentation-free-release"&&locked===m.id){locked=null;grid.inert=false;notice("未保存，可继续编辑");return;}
 if(m.kind==="presentation-free-saved"&&locked===m.id){notice("已保存副本 · 原件保持不变");return;}
 if(m.kind!=="presentation-free-export"||!ready||locked||exporting)return;
 exporting=true;locked=m.id;
 try{
  // The upstream export commits the active inline text editor.
  const blob=editor.exportPptx();grid.inert=true;notice("正在检查并导出 PPTX…");
  const output=new Uint8Array(await blob.arrayBuffer());await inspectFreePresentation(output);
  let raw="";for(let i=0;i<output.length;i+=8192)raw+=String.fromCharCode(...output.subarray(i,i+8192));
  if(locked===m.id){notice("导出完成，等待保存");publish({kind:"presentation-free-exported",id:m.id,data:btoa(raw)});}
 }catch(e){if(locked===m.id){locked=null;grid.inert=false;notice("未导出："+String(e.message||e).slice(0,120));publish({kind:"presentation-free-export-error",id:m.id,text:String(e.message||e).slice(0,200)});}}
 finally{exporting=false;}
});
(async()=>{
 try{
  const source=await inspectFreePresentation(bytes);
  editor=new PptxEditor(grid,{scale:"contain",externalMedia:false,mediaProcess:false,limits:{maxUncompressedSize:10*1024*1024,maxEntries:128},fileName:"presentation"});
  editor.on("change",edited);editor.on("slidechange",()=>requestAnimationFrame(polish));editor.on("error",({error})=>notice("编辑器："+String(error.message||error).slice(0,100)));
  await editor.load(bytes);if(editor.document.slideCount!==source.slides)throw Error("未完整导入幻灯片");
  const updatePosition=()=>position("第 "+(editor.currentSlide+1)+" / "+editor.document.slideCount+" 页"+(editor.selected?" · 已选对象":""));
  for(const event of ["selectionchange","slidechange","change"])editor.on(event,updatePosition);
  updatePosition();
  // Translate dynamic inline editor and thumbnails without replacing the component.
  const observer=new MutationObserver(()=>{requestAnimationFrame(polish)});observer.observe(grid,{childList:true,subtree:true});
  polish();ready=true;notice("双击文本框编辑 · 选择对象可调整位置和样式");publish({kind:"presentation-free-ready"});
  window.addEventListener("pagehide",()=>{observer.disconnect();editor.destroy()},{once:true});
 }catch(e){notice("无法进入自由编辑："+String(e.message||e).slice(0,160));publish({kind:"presentation-free-error",text:String(e.message||e).slice(0,200)});}
})();
