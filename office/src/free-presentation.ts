import {SaxesParser} from "saxes";
import {listZipEntries,readZipEntryData,utf8Text,assertSafeOfficeXml,buildZip} from "./ooxml-package";
const rootType="http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const packageRel="http://schemas.openxmlformats.org/package/2006/relationships";
const ct="http://schemas.openxmlformats.org/package/2006/content-types";
const pns="http://schemas.openxmlformats.org/presentationml/2006/main";
const mainType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml";
const dirs=/^(?:_rels|docProps|ppt(?:\/(?:_rels|media|embeddings|theme|charts|slides|slideLayouts|slideMasters|notesSlides|notesMasters)(?:\/_rels)?)?)\/?$/;
const allowed=/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/(?:app|core|custom)\.xml|docProps\/thumbnail\.(?:jpg|jpeg|png)|ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|presProps\.xml|viewProps\.xml|tableStyles\.xml|theme\/theme\d+\.xml|(?:slides\/slide|slideLayouts\/slideLayout|slideMasters\/slideMaster|notesSlides\/notesSlide|notesMasters\/notesMaster|charts\/chart)\d+\.xml|(?:slides\/_rels\/slide|slideLayouts\/_rels\/slideLayout|slideMasters\/_rels\/slideMaster|notesSlides\/_rels\/notesSlide|notesMasters\/_rels\/notesMaster|charts\/_rels\/chart)\d+\.xml\.rels|media\/[A-Za-z0-9_.-]+\.(?:png|jpe?g)|embeddings\/[A-Za-z0-9_.-]+\.xlsx))$/i;
const stable=/^ppt\/(?:charts|embeddings|media)\//;
function resolve(rel:string,target:string){
 if(!target||/[:\\?#%]/.test(target)||target.startsWith("//"))throw Error("不支持此关系目标");
 let a=target.startsWith("/")?[]:rel==="_rels/.rels"?[]:rel.slice(0,rel.lastIndexOf("/_rels/")).split("/");
 for(const s of target.replace(/^\//,"").split("/")){if(s===".."&&a.length)a.pop();else if(s===".."||!s||s===".")throw Error("无效关系目标");else a.push(s);}
 return a.join("/");
}
function equal(a:Uint8Array,b:Uint8Array){return a.length===b.length&&a.every((v,i)=>v===b[i]);}
async function inspectChartData(bytes:Uint8Array){
 const allow=/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/(?:core|app)\.xml|xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|styles\.xml|sharedStrings\.xml|theme\/theme\d+\.xml|tables\/table\d+\.xml|worksheets\/sheet\d+\.xml|worksheets\/_rels\/sheet\d+\.xml\.rels))$/;
 const names=new Set<string>();let main=0;
 for(const e of listZipEntries(bytes,{maxTotalUncompressedBytes:2*1024*1024,maxEntries:48})){
  if(names.has(e.name)||e.name.includes("\\")||e.name.startsWith("/")||e.name.split("/").some(p=>p===".."||p==="."))throw Error("无效图表数据");
  names.add(e.name);const data=await readZipEntryData(bytes,e);
  if(e.name.endsWith("/")&&!data.length)continue;
  if(!allow.test(e.name))throw Error("图表包含未支持的嵌入数据");
  const x=utf8Text(data);assertSafeOfficeXml(x);
  const parser=new SaxesParser({xmlns:true});parser.on("doctype",()=>{throw Error("不允许 DTD")});
  parser.on("opentag",t=>{
   const a=Object.fromEntries(Object.values(t.attributes).map(v=>[v.name,v.value]));
   if(e.name==="[Content_Types].xml"&&t.uri===ct&&t.local==="Override"&&a.PartName==="/xl/workbook.xml"&&a.ContentType==="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml")main++;
   if(t.local==="Relationship"&&t.uri===packageRel&&a.TargetMode?.toLowerCase()==="external")throw Error("图表数据含外部关系");
   if(/macroEnabled|vbaProject|oleObject|activeX/i.test(a.ContentType??""))throw Error("图表数据含活动部件");
  });parser.write(x).close();
 }
 if(main!==1||!names.has("xl/workbook.xml"))throw Error("图表数据不是普通 XLSX");
}
export async function inspectFreePresentation(bytes:Uint8Array){
 if(!bytes.length||bytes.length>5*1024*1024)throw Error("演示文稿大小超过 5 MB");
 const parts=new Map<string,Uint8Array>(),names=new Set<string>(),relationships:{from:string;target:string;type:string;id:string}[]=[];
 let main=0,root=0,slides=0,shapes=0;const slideIds:string[]=[];
 for(const e of listZipEntries(bytes)){
  const n=e.name;
  if(names.has(n)||!n||n.includes("\\")||n.startsWith("/")||n.split("/").some(p=>p===".."||p==="."))throw Error("无效 PPTX 压缩包");
  names.add(n);
  // Upstream represents empty ZIP directory placeholders without trailing slashes.
  if(e.uncompressedSize===0&&dirs.test(n)){await readZipEntryData(bytes,e);continue;}
  if(!allowed.test(n))throw Error("含未支持的部件："+n.slice(0,90));
  const data=await readZipEntryData(bytes,e);parts.set(n,data);
  if(/\.xlsx$/i.test(n)){await inspectChartData(data);continue;}
  if(/\.png$/i.test(n)){if(data.length<24||![137,80,78,71,13,10,26,10].every((v,i)=>v===data[i]))throw Error("无效 PNG");continue;}
  if(/\.jpe?g$/i.test(n)){if(data.length<4||data[0]!==255||data[1]!==216||data[2]!==255)throw Error("无效 JPEG");continue;}
  const x=utf8Text(data);assertSafeOfficeXml(x);
  const parser=new SaxesParser({xmlns:true});let first=true;const shapeIds=new Set<string>();
  parser.on("doctype",()=>{throw Error("不允许 DTD")});
  parser.on("opentag",t=>{
   const a=Object.fromEntries(Object.values(t.attributes).map(v=>[v.name,v.value]));
   if(first){first=false;if(n==="ppt/presentation.xml"&&(t.uri!==pns||t.local!=="presentation"))throw Error("无效 PPTX 主文档");if(/^ppt\/slides\/slide\d+\.xml$/.test(n)&&(t.uri!==pns||t.local!=="sld"))throw Error("无效幻灯片");}
   if(n==="[Content_Types].xml"&&t.uri===ct){
    if(t.local==="Override"&&a.PartName==="/ppt/presentation.xml"&&a.ContentType===mainType)main++;
    if(/macroEnabled|vbaProject|oleObject|activeX|digital-signature/i.test(a.ContentType??""))throw Error("不支持活动内容");
   }
   if(n.endsWith(".rels")&&t.uri===packageRel&&t.local==="Relationship"){
    if(a.TargetMode?.toLowerCase()==="external")throw Error("不支持外部关系");
    const target=resolve(n,a.Target??"");if(!a.Id||!a.Type)throw Error("无效关系");
    if(n==="_rels/.rels"&&a.Type===rootType+"officeDocument"&&target==="ppt/presentation.xml")root++;
    if(/oleObject|activeX|vbaProject|audio|video|hyperlink|digitalSignature/i.test(a.Type))throw Error("不支持活动关系");
    if(a.Type===rootType+"package"&&!/^ppt\/embeddings\/[^/]+\.xlsx$/.test(target))throw Error("不支持嵌入对象");
    relationships.push({from:n,target,type:a.Type,id:a.Id});
   }
   if(t.uri===pns){
    if(/^ppt\/slides\/slide\d+\.xml$/.test(n)&&t.local==="cNvPr"){
     if(!a.id||shapeIds.has(a.id))throw Error("幻灯片对象标识不唯一，暂不编辑");
     shapeIds.add(a.id);
    }
    if(["oleObj","control","timing","transition","custShowLst","sectionLst"].includes(t.local))throw Error("暂不支持高级功能："+t.local);
    if(n==="ppt/presentation.xml"&&t.local==="sldId"){slides++;const r=Object.values(t.attributes).find(a=>a.local==="id"&&a.uri===rootType.slice(0,-1));if(!r)throw Error("无效幻灯片引用");slideIds.push(r.value);}
    if(/^ppt\/slides\/slide\d+\.xml$/.test(n)&&["sp","pic","graphicFrame","grpSp","cxnSp"].includes(t.local))shapes++;
    if(/^ppt\/slides\/slide\d+\.xml$/.test(n)&&t.local==="sld"&&["0","false"].includes(a.show))throw Error("暂不支持隐藏幻灯片");
   }
  });parser.write(x).close();
 }
 if(main!==1||root!==1||slides<1||slides>20||shapes>400||new Set(slideIds).size!==slides)throw Error("无效文稿或超过 20 页 / 400 对象编辑范围");
 const relIds=new Set<string>();
 for(const r of relationships){const k=r.from+"\0"+r.id;if(relIds.has(k)||!parts.has(r.target))throw Error("缺失或重复的内部关系");relIds.add(k);}
 for(const id of slideIds)if(!relationships.some(r=>r.from==="ppt/_rels/presentation.xml.rels"&&r.id===id&&r.type===rootType+"slide"&&/^ppt\/slides\/slide\d+\.xml$/.test(r.target)))throw Error("缺少幻灯片部件");
 for(const n of parts.keys())if(/\.xlsx$/.test(n)&&!relationships.some(r=>r.from.startsWith("ppt/charts/_rels/")&&r.type===rootType+"package"&&r.target===n))throw Error("不支持非图表数据的嵌入工作簿");
 return {parts,slides,shapes};
}
export async function verifyPresentationCopy(source:Uint8Array,output:Uint8Array){
 const a=await inspectFreePresentation(source),b=await inspectFreePresentation(output);
 for(const [n,data] of a.parts)if(stable.test(n)&&(!b.parts.has(n)||!equal(data,b.parts.get(n)!)))throw Error("图表或原有媒体资源发生变化，停止保存");
 // Do not synthesize slide XML: the editor produces the file. Strip only empty
 // directory pseudo-parts, using the existing bounded ZIP writer.
 return buildZip([...b.parts].map(([name,data])=>({name,data})));
}
