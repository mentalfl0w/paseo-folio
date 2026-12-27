import {connectReview} from "../../review-frame.mjs";
import {PptxViewer,RECOMMENDED_ZIP_LIMITS} from "@aiden0z/pptx-renderer/browser";
import {extractOfficeOutline} from "../src/office-outline.ts";
import {zipEntryMap,listZipEntries} from "../src/ooxml-package.ts";
function el(parent,tag,text="",className=""){
 const node=document.createElement(tag);node.textContent=text;node.className=className;parent.append(node);return node;
}
export async function renderPresentation(root,bar,bytes){
 root.className="presentation-root";bar.classList.add("presentation-bar");
 el(bar,"strong","幻灯片");
 const prev=el(bar,"button","‹");prev.setAttribute("aria-label","上一页");
 const meter=el(bar,"span","","page-meter");
 const next=el(bar,"button","›");next.setAttribute("aria-label","下一页");
 el(bar,"span","","toolbar-spacer");
 const layout=el(bar,"button","版式"),outlineButton=el(bar,"button","提纲");
 const rail=el(root,"aside","","slide-rail");rail.setAttribute("aria-label","幻灯片页列表");
 const scene=el(root,"article","","slide-scene"),surface=el(scene,"div","","upstream-slide");
 const paper=el(scene,"section","","slide-outline");paper.hidden=true;
 const footer=el(scene,"div","","slide-info");
 const info=el(footer,"span","正在加载演示文稿…"),warning=el(footer,"span","","slide-warning");
 let outline={slides:[]};try{outline=await extractOfficeOutline("pptx",bytes,zipEntryMap(listZipEntries(bytes)),90000);}catch{}
 const slides=(outline.slides||[]).map(s=>s.title?s:{...s,title:s.bullets[0]||"",bullets:s.bullets.slice(1)});
 let viewer,active=0,mode="layout",count=slides.length,busy=false;
 const pages=[],handles=[];
 // Untrusted documents never navigate the frame or request remote media.
 document.addEventListener("click",e=>{if(e.target?.closest?.("a")){e.preventDefault();e.stopPropagation();}},true);
 try{
  viewer=await PptxViewer.open(bytes,surface,{
   renderMode:"slide",fitMode:"contain",externalMedia:"block",pdfjs:false,
   zipLimits:RECOMMENDED_ZIP_LIMITS,lazyMedia:true,lazySlides:true,
   onSlideError:()=>{warning.textContent="该页存在无法渲染的内容，可切换提纲";},
   onNodeError:()=>{warning.textContent="部分对象无法渲染"},
  });
  count=viewer.slideCount;
 }catch{mode="outline";layout.disabled=true;surface.hidden=true;}
 if(!count)throw Error("没有可显示的幻灯片");
 const thumbnailObserver=new IntersectionObserver(entries=>{
   for(const entry of entries){if(!entry.isIntersecting)continue;thumbnailObserver.unobserve(entry.target);
    const i=Number(entry.target.dataset.index);
    if(viewer)try{const h=viewer.renderThumbnailToContainer(i,entry.target,{width:Math.max(70,entry.target.clientWidth)});if(h){handles.push(h);h.ready?.catch(()=>{});}}catch{}
   }
 },{root:rail,rootMargin:"200px"});
 for(let i=0;i<count;i++){
  const b=el(rail,"button","","slide-thumb"),title=slides[i]?.title||"";
  b.setAttribute("aria-label","第 "+(i+1)+" 页"+(title?" "+title:""));
  const thumb=el(b,"div","","upstream-thumb");thumb.dataset.index=String(i);
  if(viewer)thumbnailObserver.observe(thumb);
  else el(thumb,"div",title||"提纲","thumb-fallback");
  el(b,"span",(i+1)+" "+title,"thumb-label");
  b.onclick=()=>show(i,mode);pages.push(b);
 }
 async function show(index,newMode){
  if(busy)return;busy=true;
  active=Math.max(0,Math.min(count-1,index));mode=newMode;
  pages.forEach((b,i)=>{b.classList.toggle("current",active===i);b.setAttribute("aria-current",active===i?"page":"false");});
  meter.textContent=(active+1)+" / "+count;
  prev.disabled=active===0;next.disabled=active===count-1;
  layout.classList.toggle("current",mode==="layout");outlineButton.classList.toggle("current",mode==="outline");
  paper.hidden=mode!=="outline";surface.hidden=mode!=="layout";
  warning.textContent="";
  try{
   if(mode==="layout"&&viewer){info.textContent="只读 · PPTX 原版式预览";await viewer.goToSlide(active);warning.textContent||="字体与复杂对象可能存在差异";}
   else {info.textContent="只读 · 文本提纲";paper.replaceChildren();el(paper,"small","第 "+(active+1)+" 页");el(paper,"h2",slides[active]?.title||"无标题");for(const v of slides[active]?.bullets||[])el(paper,"p",typeof v==="string"?v:v.text||"");if(!slides[active])el(paper,"p","此页没有可用的文本提纲");}
  }catch{warning.textContent="该页无法完整显示，可切换提纲";}finally{busy=false;}
 }
 prev.onclick=()=>show(active-1,mode);next.onclick=()=>show(active+1,mode);
 layout.onclick=()=>show(active,"layout");outlineButton.onclick=()=>show(active,"outline");
 window.addEventListener("keydown",e=>{if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&(e.key==="ArrowRight"||e.key==="ArrowLeft")){e.preventDefault();show(active+(e.key==="ArrowRight"?1:-1),mode);}});
 window.addEventListener("pagehide",()=>{thumbnailObserver.disconnect();for(const h of handles)h.dispose();viewer?.destroy();},{once:true});
 await show(0,mode);
 let request=0;
 connectReview(async(items,index,mark)=>{
   const ticket=++request;
   const page=item=>Number(/^幻灯片 (\d+)$/.exec(item.after?.location)?.[1])-1;
   const item=items[index],n=page(item);
   if(!pages[n])return;
   while(busy)await new Promise(r=>setTimeout(r,30));
   if(ticket!==request)return;
   if(active!==n)await show(n,mode);
   items.forEach((item,i)=>mark(pages[page(item)],i,false));
   pages[n].scrollIntoView({block:"nearest"});
   const a=item.before?.text.split("\n")||[],b=item.after.text.split("\n");
   const needle=b.find((s,i)=>s!==a[i]);
   const host=mode==="layout"?surface:paper;
   const exact=[...host.querySelectorAll("*")].filter(el=>!el.children.length&&el.textContent.trim()===needle?.trim());
   mark(exact.length===1?exact[0]:host,index);
 });
}
