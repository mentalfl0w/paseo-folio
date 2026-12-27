import {SaxesParser} from "saxes";
import {generateWord,generateSpreadsheet,generatePresentation} from "./generate.mjs";
import {buildZip,listZipEntries,readZipEntryData,utf8Text,utf8Bytes,escapeXml,assertSafeOfficeXml,decodedXmlValue} from "./src/ooxml-package.ts";
import {openXlsxWorkbook,parseRange,parseCellReference} from "./src/xlsx-workbook.ts";
const unpack=async bytes=>{
 const entries=listZipEntries(bytes),parts=new Map();
 for(const e of entries){
 if(parts.has(e.name)||e.name.split("/").some(p=>p===".."||p==="." )||e.name.startsWith("/")||e.name.includes("\\"))throw Error("无效压缩包");
 parts.set(e.name,await readZipEntryData(bytes,e));
 }
 return parts
}
const xml=(p,n)=>{const b=p.get(n);if(!b)throw Error("缺少 Office 部件");const s=utf8Text(b);assertSafeOfficeXml(s);return s};
const set=(p,n,x)=>p.set(n,utf8Bytes(x));
const pack=p=>buildZip([...p].map(([name,data])=>({name,data})));
function renderText(v){return escapeXml(v).replace(/\r\n|\r|\n/g," "); }
function secureRevision(p) {
 for(const n of p.keys()){
  if(n.endsWith("/")&&p.get(n).length===0)continue;
  if(/vbaProject|\/embeddings\/|\/externalLinks\/|_xmlsignatures/i.test(n))throw Error("暂不修改含宏、嵌入对象、外部链接或数字签名的文件");
  if(n.endsWith(".rels")&&/TargetMode\s*=\s*["']External["']/i.test(xml(p,n)))throw Error("暂不修改包含外部关系的文件");
 }
}
function replaceUnique(xml,tag,before,after){
 const pat=new RegExp("<"+tag+"(?=[ >])([^>]*)>([^<]*)</"+tag+">","g");
 let count=0;
 const next=xml.replace(pat,(full,attrs,value)=>{
 if(decodedXmlValue(value)!==before)return full;count++;
 return "<"+tag+attrs+">"+renderText(after)+"</"+tag+">"
 });
 if(count!==1)throw Error("原文没有唯一完整文本节点，不能安全修改");
 return next
}
function newCell(ref,value,oldAttrs){
 const attrs=oldAttrs.replace(/\s+t=(?:"[^"]*"|'[^']*')/g,"").replace(/\s*\/$/,"");
 if(value===null)return "<c"+attrs+"/>";
 if(typeof value==="number")return "<c"+attrs+"><v>"+value+"</v></c>";
 if(typeof value==="boolean")return '<c'+attrs+' t="b"><v>'+(value?1:0)+'</v></c>';
 if(typeof value==="object")return '<c'+attrs+'><f>'+escapeXml(value.formula.replace(/^=/,""))+'</f></c>';
 return '<c'+attrs+' t="inlineStr"><is><t xml:space="preserve">'+escapeXml(value)+'</t></is></c>';
}
export async function execute(spec,bytes){
 if(spec.kind==="xlsx") return generateSpreadsheet(spec);
 if(spec.kind==="docx") return generateWord(spec);
 if(spec.kind==="pptx") return generatePresentation(spec);
 // Existing exact, guarded revisions stay deliberately narrow until a
 // round-trip engine passes the original-file preservation tests.
 const p=await unpack(bytes);secureRevision(p);
 if(spec.kind==="replace"){
 const word=spec.source.endsWith(".docx");
 const n=word?"word/document.xml":"ppt/slides/slide"+spec.slide+".xml";
 set(p,n,replaceUnique(xml(p,n),word?"w:t":"a:t",spec.before,spec.after));
 return pack(p)
 }
 if(spec.kind==="cell"){
 const w=await openXlsxWorkbook(bytes),sheet=w.sheets.find(s=>s.name===spec.sheet);
 if(!sheet||sheet.hidden||!/^xl\/worksheets\/[^/]+\.xml$/.test(sheet.path))throw Error("工作表不可修改");
 const data=await w.readSheet(sheet),cell=data.cells.find(c=>c.reference===spec.cell),rc=parseCellReference(spec.cell);
 if(!cell||!rc||cell.formula||cell.formulaType||data.omittedCells||(cell.displayedValue??cell.rawValue)!==spec.before||data.mergedRanges.some(r=>{const m=parseRange(r);return m&&rc.row>=m.firstRow&&rc.row<=m.lastRow&&rc.column>=m.firstColumn&&rc.column<=m.lastColumn}))throw Error("单元格不是可修改的唯一普通值，或旧值已变化");
 let count=0;
 const s=xml(p,sheet.path).replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,(all,attrs,body)=>{
 if(!new RegExp('\\br=["\\\']'+spec.cell+'["\\\']').test(attrs))return all;
 if(!body||/<f\b|<extLst\b/.test(body))throw Error("暂不修改此单元格");
 count++;return newCell(spec.cell,spec.value,attrs)
 });
 if(count!==1)throw Error("无法定位单元格");
 set(p,sheet.path,s);
 const n="xl/workbook.xml";let book=xml(p,n);
 if(/<calcPr\b[^>]*\/>/.test(book))book=book.replace(/<calcPr\b[^>]*\/>/,'<calcPr fullCalcOnLoad="1" forceFullCalc="1"/>');
 else book=book.replace("</workbook>",'<calcPr fullCalcOnLoad="1" forceFullCalc="1"/></workbook>');
 set(p,n,book);return pack(p)
 }
 throw Error("未支持的操作")
}

// A separate user-driven values-only path. Never export the grid's workbook model.
export async function executeSheetValues(edits,bytes){
 const {isPlainCell,plainValue,validPlain,coercePlain}=await import("./src/value-edit.ts");
 const workbook=await openXlsxWorkbook(bytes);
 if(workbook.omittedSheets)throw Error("工作表超出编辑范围");
 if(!Array.isArray(edits)||edits.length<1||edits.length>20)throw Error("单次最多修改 20 个普通单元格");
 const seen=new Set(),sheetName=edits[0].sheet;
 const sheet=workbook.sheets.find(s=>s.name===sheetName&&!s.hidden);
 if(!sheet)throw Error("工作表不可修改");
 const d=await workbook.readSheet(sheet,{cellLimit:5000});
 if(d.omittedCells||d.lastRow>500||d.lastColumn>50||d.lastRow*d.lastColumn>20000)throw Error("表格超出值编辑范围");
 for(const e of edits){
  const c=d.cells.find(c=>c.reference===e.cell);
  if(e.sheet!==sheetName||seen.has(e.cell)||!c||!isPlainCell(c,d)||!validPlain(e.value)||coercePlain(e.value,plainValue(c))!==e.value||
  (c.displayedValue??c.rawValue??"")!==e.before)throw Error("单元格不可编辑、内容已变化或值类型不符");
  seen.add(e.cell);
 }
 let result=bytes;
 for(const e of edits)result=await execute({kind:"cell",...e},result);
 return result;
}
export async function executeWordCopy(edits,bytes){
 const {planWordEdits}=await import("./src/word-copy.ts");
 const p=await unpack(bytes);secureRevision(p);
 if(p.has("word/settings.xml")&&/<(?:[A-Za-z_][\w.-]*:)?documentProtection\b/.test(xml(p,"word/settings.xml")))throw Error("不修改受保护文档");
 const n="word/document.xml";set(p,n,planWordEdits(xml(p,n),edits));return pack(p);
}

// Regenerated DOCX is a different product contract from exact OOXML reviews.
// Validate both packages and reject unsupported/protected sources, active parts,
// and external relationships before publishing to the workspace.
export async function validateFreeWord(bytes){
 const {inspectWordBody}=await import("./src/word-copy.ts");
 const p=await unpack(bytes);secureRevision(p);
 if(p.has("word/settings.xml")&&/<(?:[A-Za-z_][\w.-]*:)?documentProtection\b/.test(xml(p,"word/settings.xml")))throw Error("不修改受保护文档");
 const CT="http://schemas.openxmlformats.org/package/2006/content-types";
 const REL="http://schemas.openxmlformats.org/package/2006/relationships";
 const DOC="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument";
 const MIME="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
 let main=0,root=0;
 for(const n of p.keys()){
  if(!/\.(?:xml|rels)$/i.test(n))continue;
  const s=xml(p,n),parser=new SaxesParser({xmlns:true});
  parser.on("doctype",()=>{throw Error("不允许 DTD")});
  parser.on("opentag",t=>{
   const attrs=Object.fromEntries(Object.values(t.attributes).map(a=>[a.name,a.value]));
   if(n==="[Content_Types].xml"&&t.uri===CT&&t.local==="Override"&&attrs.PartName==="/word/document.xml"&&attrs.ContentType===MIME)main++;
   if(n.endsWith(".rels")&&t.uri===REL&&t.local==="Relationship"){
    if(attrs.TargetMode?.toLowerCase()==="external")throw Error("不允许外部关系");
    if(n==="_rels/.rels"&&attrs.Type===DOC&&["word/document.xml","/word/document.xml"].includes(attrs.Target))root++;
   }
   if(n==="[Content_Types].xml"&&/macroEnabled|vbaProject|oleObject|activeX/i.test(attrs.ContentType??""))throw Error("不允许活动内容");
  });
  parser.write(s).close();
 }
 if(main!==1||root!==1)throw Error("无法确认 DOCX 主文档");
 inspectWordBody(xml(p,"word/document.xml"));
}
export {inspectFreeSheet} from "./src/free-sheet.ts";
export {inspectFreePresentation,verifyPresentationCopy} from "./src/free-presentation.ts";

// Merge only previously compared, server-derived content onto the original package.
export async function executeMerge(ext,changes,bytes,proposal){
 const p=await unpack(bytes);secureRevision(p);
 if(!changes.length)return bytes;
 if(ext==="docx"){
  const {mergeWord}=await import("./src/merge-word.ts");
  if(p.has("word/settings.xml")&&/documentProtection/.test(xml(p,"word/settings.xml")))throw Error("受保护的文档");
  const n="word/document.xml";
  set(p,n,mergeWord(xml(p,n),changes));
  return pack(p);
 }
 if(ext==="pptx"){
  const {slideParts}=await import("./src/office-outline.ts");
  const parts=await slideParts(bytes,new Map(listZipEntries(bytes).map(e=>[e.name,e])));
  for(const {before,after} of changes){
   if(!before||!after||before.location!==after.location)throw Error("非同页文字");
   const part=parts[Number(/^幻灯片 (\d+)$/.exec(before.location)?.[1])-1];
   const a=before.text.split("\n"),b=after.text.split("\n"),diff=a.map((s,i)=>s!==b[i]?i:-1).filter(i=>i>=0);
   if(!part||a.length!==b.length||diff.length!==1||!a[diff[0]]||!b[diff[0]])throw Error("无法定位文字");
   set(p,part,replaceUnique(xml(p,part),"a:t",a[diff[0]],b[diff[0]]));
  }
  return pack(p);
 }
 if(ext!=="xlsx")throw Error("不支持");
 const {plainValue,isPlainCell}=await import("./src/value-edit.ts");
 const book=await openXlsxWorkbook(proposal);
 const edits=[];
 const cache=new Map();
 for(const {before,after,rewritten} of changes){
  if(!before||before.location!==after?.location)throw Error("仅支持已有单元格");
  const match=/^(.+) · ([A-Z]+[1-9]\d*)$/.exec(before.location);
  const sheet=book.sheets.find(s=>s.name===match?.[1]&&!s.hidden);
  if(!sheet)throw Error("无法定位工作表");
  if(!cache.has(sheet.name))cache.set(sheet.name,await book.readSheet(sheet,{cellLimit:5000}));
  const data=cache.get(sheet.name),cell=data.cells.find(c=>c.reference===match[2]);
  if(!cell||!isPlainCell(cell,data))throw Error("非普通值");
  if(rewritten&&typeof plainValue(cell)!=="string")throw Error("仅重写文本单元格");
  edits.push({sheet:sheet.name,cell:cell.reference,before:before.text,value:rewritten?after.text:plainValue(cell)});
 }
 return executeSheetValues(edits,bytes);
}
