// A bounded, local OOXML slide model. This is a simplified layout reader, not
// a PowerPoint engine. Never resolve external OOXML relationships.
import { DomUtils, parseDocument } from "htmlparser2";
import { readZipTextEntry, readZipEntryData, relationshipEntries } from "./src/ooxml-package.ts";
import { slideParts } from "./src/office-outline.ts";
const tag = n => DomUtils.isTag(n) ? n.name.split(":").pop() : "";
const children = (n, name) => (n?.children || []).filter(x => tag(x) && (!name || tag(x) === name));
const child = (n, name) => children(n, name)[0];
const attr = (n,k) => n?.attribs?.[k];
const text = n => n?.children?.filter(DomUtils.isText).map(x=>x.data).join("")||"";
const n = (v, def=0) => v == null || !Number.isFinite(Number(v)) ? def : Number(v);
const px = v => n(v)/9525;
const root = xml => xml ? children(parseDocument(xml,{xmlMode:true}))[0] : undefined;
const themeBase={dk1:"#000000",lt1:"#ffffff",dk2:"#25364a",lt2:"#f2f2f2",accent1:"#4472c4",accent2:"#ed7d31",accent3:"#a5a5a5",accent4:"#ffc000",accent5:"#5b9bd5",accent6:"#70ad47"};
const schemeAliases={bg1:"lt1",bg2:"lt2",tx1:"dk1",tx2:"dk2"};
const directShapes = r => children(child(child(r,"cSld"),"spTree")).filter(x=>!["nvGrpSpPr","grpSpPr","extLst"].includes(tag(x)));
const ph = s => child(child(child(s,"nvSpPr"),"nvPr"),"ph");
function matchPlaceholder(s, from) {
 const p=ph(s); if(!p)return;
 const id=attr(p,"idx"),type=attr(p,"type")||"body";
 return from.find(x=>ph(x)&&id!==undefined&&attr(ph(x),"idx")===id)
   ||from.find(x=>ph(x)&&((attr(ph(x),"type")||"body")===type||(["title","ctrTitle"].includes(type)&&["title","ctrTitle"].includes(attr(ph(x),"type")))));
}
function color(node, palette, fallback=undefined) {
 const fill=child(node,"solidFill")||node;
 const explicit=child(fill,"srgbClr"),sch=child(fill,"schemeClr"),sys=child(fill,"sysClr");
 const raw=attr(explicit,"val")||attr(sys,"lastClr");
 if(raw&&/^[a-fA-F0-9]{6}$/.test(raw))return "#"+raw;
 const key=attr(sch,"val");
 return palette[schemeAliases[key]||key]||fallback;
}
function box(xfrm) {
 const off=child(xfrm,"off"), ext=child(xfrm,"ext");
 if(!off||!ext)return;
 const x=px(attr(off,"x")),y=px(attr(off,"y")),w=px(attr(ext,"cx")),h=px(attr(ext,"cy"));
 if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0||Math.max(Math.abs(x),Math.abs(y),w,h)>16000)return;
 return {x,y,w,h,rotation:Math.max(-360,Math.min(360,n(attr(xfrm,"rot"))/60000))};
}
function runStyle(p, pal, defaults) {
 const size=n(attr(p,"sz"),defaults.size*75)/75;
 return {
  size:Math.max(4,Math.min(300,size)), bold:attr(p,"b")!=null?attr(p,"b")==="1":defaults.bold,
  italic:attr(p,"i")!=null?attr(p,"i")==="1":defaults.italic,
  underline:attr(p,"u")!=null?attr(p,"u")!=="none":defaults.underline,
  color:color(p,pal,defaults.color),
  font:attr(child(p,"latin"),"typeface")||defaults.font,
 };
}
function paragraphs(body, pal, title, inherited, warnings) {
 const result=[];
 let remaining=16000,runBudget=400;
 const list=children(body,"p");
 if(list.length>100)warnings.add("部分文字段落未显示");
 for(const p of list.slice(0,100)){
  const props=child(p,"pPr"), base=child(props,"defRPr");
  const defaultStyle=runStyle(base,pal,{size:title?40:24,bold:false,italic:false,underline:false,color:pal.dk1,font:"Arial",...inherited});
  const level=Math.min(8,Math.max(0,n(attr(props,"lvl"))));
  const bu=child(props,"buChar");
  const bullet=child(props,"buNone")?"":attr(bu,"char")||(child(props,"buAutoNum")?"•":"");
  const runs=[];
  for(const r of children(p)){
   if(tag(r)==="br"){runs.push({text:"\n",...defaultStyle});continue;}
   if(!["r","fld"].includes(tag(r)))continue;
   const value=text(child(r,"t")); if(!value)continue;
   if(runBudget<=0||remaining<=0){warnings.add("部分文字未显示");break;}
   if(value.length>remaining)warnings.add("部分文字未显示");
   let visible=value.slice(0,remaining);if(/[\uD800-\uDBFF]$/.test(visible))visible=visible.slice(0,-1);
   remaining-=visible.length;runBudget--;
   runs.push({text:visible,...runStyle(child(r,"rPr"),pal,defaultStyle)});
  }
  if(runs.length||result.length)result.push({
   align:({ctr:"center",r:"right",just:"justify"})[attr(props,"algn")]||"left",
   margin:Math.max(0,Math.min(300,px(attr(props,"marL"))||level*18)),
   bullet:bullet?.slice(0,4), runs,
  });
 }
 return result;
}
function toBase64(bytes){let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw);}
function imageMime(b){
 if(b.length>=8&&b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10)return "image/png";
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return "image/jpeg";
 return null;
}
export async function readSlideLayouts(bytes, entries, maxSlides=40) {
 const parsed=new Map(),relationships=new Map(),pictures=new Map();
 const load=async part=>{if(!parsed.has(part))parsed.set(part,root(await readZipTextEntry(bytes,entries,part)));return parsed.get(part);};
 const rel=async part=>{
  if(relationships.has(part))return relationships.get(part);
  const i=part.lastIndexOf("/"),dir=part.slice(0,i),base=part.slice(i+1);
  const result=relationshipEntries(await readZipTextEntry(bytes,entries,dir+"/_rels/"+base+".rels"),dir);relationships.set(part,result);return result;
 };
 const manifest=await load("ppt/presentation.xml");
 const dim=child(manifest,"sldSz");
 const width=px(attr(dim,"cx")),height=px(attr(dim,"cy"));
 if(!width||!height||width<100||height<100||width>8000||height>8000)throw new Error("Unsupported slide dimensions");
 const parts=await slideParts(bytes,entries), slides=[];
 for(const part of parts.slice(0,maxSlides)){
  const slide=await load(part),rels=await rel(part);
  const target=(r,k)=>r.find(x=>x.type?.endsWith("/"+k))?.target;
  const layoutPart=target(rels,"slideLayout"),layout=layoutPart?await load(layoutPart):undefined;
  const masterPart=layoutPart?target(await rel(layoutPart),"slideMaster"):undefined;
  const master=masterPart?await load(masterPart):undefined;
  const themePart=masterPart?target(await rel(masterPart),"theme"):undefined;
  const theme=themePart?await load(themePart):undefined;
  const palette={...themeBase};
  for(const x of children(child(child(theme,"themeElements"),"clrScheme"))){
   const c=color(x,palette);if(c)palette[tag(x)]=c;
  }
  const bg=child(child(slide,"cSld"),"bg")||child(child(layout,"cSld"),"bg")||child(child(master,"cSld"),"bg");
  const background=color(child(bg,"bgPr")||child(bg,"bgRef"),palette,palette.lt1);
  const shapes=[], warnings=new Set();
  if(child(child(bg,"bgPr"),"gradFill")||child(child(bg,"bgPr"),"blipFill"))warnings.add("复杂背景");
  const all=directShapes(slide);
  if(all.length>100)warnings.add("超出单页 100 个对象的上限");
  for(const s of all.slice(0,100)){
   const kind=tag(s);
   if(kind!=="sp"&&kind!=="pic"){warnings.add("组合、图表、表格或其他复杂对象");continue;}
   const inherited=matchPlaceholder(s,directShapes(layout));
   const masterShape=matchPlaceholder(inherited||s,directShapes(master));
   const props=child(s,"spPr");
   const xfrm=child(props,"xfrm")||child(child(inherited,"spPr"),"xfrm")||child(child(masterShape,"spPr"),"xfrm");
   const geometry=box(xfrm);
   if(!geometry){warnings.add("未能定位的对象");continue;}
   if(attr(xfrm,"flipH")==="1"||attr(xfrm,"flipV")==="1")warnings.add("对象翻转");
   if(kind==="pic"){
    const blipFill=child(s,"blipFill"),blip=child(blipFill,"blip");
    const id=Object.entries(blip?.attribs||{}).find(([k])=>k.endsWith(":embed"))?.[1];
    const name=rels.find(x=>x.id===id)?.target,entry=name&&/^ppt\/media\/[^/]+\.(?:png|jpe?g)$/i.test(name)?entries.get(name):undefined;
    if(!entry){warnings.add("非本地或不支持的图片");continue;}
    if(!pictures.has(name)){const data=await readZipEntryData(bytes,entry),mime=imageMime(data);pictures.set(name,mime?"data:"+mime+";base64,"+toBase64(data):null);}
    const src=pictures.get(name);
    if(!src){warnings.add("不支持的图片编码");continue;}
    if(child(blipFill,"srcRect"))warnings.add("图片裁切未还原");
    shapes.push({...geometry,kind:"image",src});
    continue;
   }
   const geom=attr(child(props,"prstGeom"),"prst")||"rect";
   if(!["rect","roundRect","ellipse"].includes(geom)||child(props,"custGeom"))warnings.add("复杂形状");
   const fill=child(props,"noFill")?"transparent":color(props,palette,"transparent");
   if(child(props,"gradFill")||child(props,"blipFill")||child(props,"pattFill"))warnings.add("复杂填充");
   const line=child(props,"ln"),stroke=child(line,"noFill")?"transparent":color(line,palette,"transparent");
   const body=child(s,"txBody"),bp=child(body,"bodyPr")||child(child(inherited,"txBody"),"bodyPr")||child(child(masterShape,"txBody"),"bodyPr");
   const type=attr(ph(s),"type"),title=["title","ctrTitle"].includes(type);
   if(attr(bp,"vert")&&attr(bp,"vert")!=="horz")warnings.add("竖排文字");
   const margin=[["lIns",9.6],["tIns",4.8],["rIns",9.6],["bIns",4.8]].map(([key,d])=>Math.max(0,Math.min(300,attr(bp,key)==null?d:px(attr(bp,key)))));
   shapes.push({...geometry,kind:"shape",geom,fill,stroke,strokeWidth:Math.max(0,Math.min(10,px(attr(line,"w"))||1)),margin,
     anchor:attr(bp,"anchor")==="ctr"?"center":attr(bp,"anchor")==="b"?"flex-end":"flex-start",
     paragraphs:paragraphs(body,palette,title,undefined,warnings)});
  }
  // Master/layout decoration isn't reconstructed; flag visible non-placeholder items.
  if([...directShapes(layout),...directShapes(master)].some(s=>!ph(s))&&attr(slide,"showMasterSp")!=="0")warnings.add("母版装饰");
  slides.push({background,shapes,warnings:[...warnings]});
 }
 return {width,height,slides,total:parts.length};
}
