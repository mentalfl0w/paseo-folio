import { readSlideLayouts } from "./slides.mjs";
import { extractOfficeOutline } from "./src/office-outline.ts";
function element(parent,tag,content="",className=""){
 const node=document.createElement(tag);node.textContent=content;node.className=className;parent.append(node);return node;
}
function slideCanvas(parent,deck,slide,mini=false){
 const outer=element(parent,"div","","slide-canvas");
 outer.style.aspectRatio=deck.width+" / "+deck.height;
 const surface=element(outer,"div","","slide-surface");
 Object.assign(surface.style,{width:deck.width+"px",height:deck.height+"px",background:slide.background});
 const fit=()=>{surface.style.transform="scale("+outer.clientWidth/deck.width+")";};
 const observer=new ResizeObserver(fit);observer.observe(outer);fit();
 // Destroy observers when the active scene changes.
 outer.dispose=()=>observer.disconnect();
 for(const s of slide.shapes){
  const shape=element(surface,"div","","slide-object");
  Object.assign(shape.style,{left:s.x+"px",top:s.y+"px",width:s.w+"px",height:s.h+"px",transform:"rotate("+s.rotation+"deg)"});
  if(s.kind==="image"){
   const img=element(shape,"img");img.src=s.src;img.alt="";img.style.cssText="width:100%;height:100%;object-fit:fill;display:block";continue;
  }
  Object.assign(shape.style,{backgroundColor:s.fill,border:s.strokeWidth+"px solid "+s.stroke,borderRadius:s.geom==="ellipse"?"50%":s.geom==="roundRect"?"12px":"0",
    justifyContent:s.anchor,padding:[s.margin[1],s.margin[2],s.margin[3],s.margin[0]].map(n=>n+"px").join(" ")});
  for(const p of s.paragraphs){
   const line=element(shape,"div","","slide-paragraph");
   Object.assign(line.style,{textAlign:p.align,paddingLeft:p.margin+"px",fontSize:(p.runs[0]?.size||22)+"px"});
   if(p.bullet)element(line,"span",p.bullet+" ");
   for(const r of p.runs){
    const span=element(line,"span",r.text);
    Object.assign(span.style,{fontSize:r.size+"px",fontWeight:r.bold?"700":"400",fontStyle:r.italic?"italic":"normal",textDecoration:r.underline?"underline":"none",color:r.color,
      fontFamily:r.font&&!r.font.startsWith("+")?r.font+", Arial, sans-serif":"Arial, sans-serif"});
   }
  }
 }
 if(mini)outer.setAttribute("aria-hidden","true");
 return outer;
}
export async function renderPresentation(root,bar,b,entries){
 const outline=await extractOfficeOutline("pptx",b,entries,90000);
 let deck;
 try{deck=await readSlideLayouts(b,entries);}catch{/* outline is still available */}
 const slides=outline.slides;
 if(!slides.length)throw Error("Empty deck");
 const count=Math.max(slides.length,deck?.total||0);
 root.className="presentation-root";
 bar.classList.add("presentation-bar");
 const brand=element(bar,"strong","幻灯片");
 const previous=element(bar,"button","‹");previous.setAttribute("aria-label","上一页");
 const meter=element(bar,"span","","page-meter");
 const next=element(bar,"button","›");next.setAttribute("aria-label","下一页");
 const spacer=element(bar,"span","","toolbar-spacer");
 const layout=element(bar,"button","版式");
 const textMode=element(bar,"button","提纲");
 layout.disabled=!deck;
 let active=0,mode=deck?"layout":"outline";
 const rail=element(root,"aside","","slide-rail");rail.setAttribute("aria-label","幻灯片页列表");
 const scene=element(root,"article","","slide-scene");
 const pages=[];
 const miniDisposers=[];
 for(let i=0;i<count;i++){
  const button=element(rail,"button","","slide-thumb");
  button.setAttribute("aria-label","第 "+(i+1)+" 页"+(slides[i]?.title?" "+slides[i].title:""));
  if(deck?.slides[i])miniDisposers.push(slideCanvas(button,deck,deck.slides[i],true).dispose);
  else element(button,"div",(slides[i]?.title||"提纲").slice(0,40),"thumb-fallback");
  element(button,"span",(i+1)+"  "+(slides[i]?.title||"无标题").slice(0,32),"thumb-label");
  button.onclick=()=>{active=i;show();};
  pages.push(button);
 }
 let dispose;
 function show(){
  dispose?.();dispose=undefined;
  scene.textContent="";
  pages.forEach((b,i)=>{b.classList.toggle("current",active===i);b.setAttribute("aria-current",active===i?"page":"false");});
  meter.textContent=(active+1)+" / "+count;
  previous.disabled=active===0;next.disabled=active===count-1;
  layout.classList.toggle("current",mode==="layout");
  textMode.classList.toggle("current",mode==="outline");
  layout.setAttribute("aria-pressed",String(mode==="layout"));textMode.setAttribute("aria-pressed",String(mode==="outline"));
  const model=deck?.slides[active];
  if(mode==="layout"&&model){
   const canvas=slideCanvas(scene,deck,model);dispose=canvas.dispose;
   const footer=element(scene,"div","","slide-info");
   element(footer,"span","只读 · 简化版式预览");
   if(model.warnings.length)element(footer,"span","未完整还原："+model.warnings.join("、"),"slide-warning");
   else element(footer,"span","字体与主题效果可能有差异","slide-warning");
  }else{
   const row=slides[active],paper=element(scene,"section","","slide-outline");
   element(paper,"small",mode==="layout"?"本页仅提供文本提纲":"第 "+(active+1)+" 页 · 文本提纲");
   element(paper,"h2",row?.title||"无标题");
   for(const bullet of row?.bullets||[])element(paper,"p",bullet);
   if(!row)element(paper,"p","已达文本预览上限。请使用完整阅读器。");
  }
  if(outline.truncated||deck&&deck.slides.length<count)element(scene,"p","部分页面或内容未解析，请使用完整阅读器复核。","slide-warning");
 }
 function go(delta){active=Math.max(0,Math.min(count-1,active+delta));show();pages[active]?.scrollIntoView({block:"nearest",inline:"nearest"});}
 previous.onclick=()=>go(-1);next.onclick=()=>go(1);
 layout.onclick=()=>{mode="layout";show();};
 textMode.onclick=()=>{mode="outline";show();};
 window.addEventListener("keydown",e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
  if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();go(e.key==="ArrowRight"?1:-1);}
 });
 window.addEventListener("pagehide",()=>{dispose?.();miniDisposers.forEach(fn=>fn());},{once:true});
 show();
}
