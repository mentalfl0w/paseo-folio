import {SaxesParser} from "saxes";
import {listZipEntries,readZipEntryData,utf8Text,assertSafeOfficeXml} from "./ooxml-package";
import {openXlsxWorkbook,parseCellReference,parseRange,columnIndex,type XlsxSheetData} from "./xlsx-workbook";
export const freeSheetRows=500,freeSheetCols=50,freeSheetCells=5000,freeSheetCount=8;
const allowedFns=new Set(["SUM","AVERAGE","COUNT","MIN","MAX","ROUND","ABS"]);
export function localSheetFormula(value:string){
 const f=value.replace(/^=/,"");
 if(!f||f.length>150||!/^[A-Z0-9$+*/^%().,: <>=-]+$/i.test(f))return false;
 // Deliberately only local arithmetic/ranges/aggregates, not external or cross-sheet references.
 for(const m of f.matchAll(/([A-Z][A-Z0-9]*)\s*\(/gi))if(!allowedFns.has(m[1].toUpperCase()))return false;
 for(const m of f.matchAll(/\$?([A-Z]{1,3})\$?(\d+)/gi))if(columnIndex(m[1])>freeSheetCols||Number(m[2])<1||Number(m[2])>freeSheetRows)return false;
 const rest=f.replace(/\b(?:SUM|AVERAGE|COUNT|MIN|MAX|ROUND|ABS)\s*(?=\()/gi,"").replace(/\$?[A-Z]{1,3}\$?\d+/gi,"").replace(/\d+(?:\.\d*)?(?:E[+-]?\d+)?/gi,"");
 return /^[+*/^%().,: <>=-]*$/.test(rest);
}
const sizeRange=(r:string)=>{const p=parseRange(r);if(!p||p.lastRow>freeSheetRows||p.lastColumn>freeSheetCols)throw Error("工作表超出 500 行 / 50 列");};
const mainType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml";
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const allowedPart=/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/(?:app|core)\.xml|xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|styles\.xml|sharedStrings\.xml|calcChain\.xml|theme\/theme\d+\.xml|worksheets\/sheet\d+\.xml))$/;
const unsupported=new Set(["sheetProtection","workbookProtection","protectedRanges","conditionalFormatting","dataValidations","autoFilter","sortState","drawing","legacyDrawing","picture","oleObjects","controls","tableParts","pivotTableParts","hyperlinks","definedName","extLst","pane","sheetCalcPr","customSheetViews","scenarios","rowBreaks","colBreaks","sheetFormatPrX"]);
export function sheetCellValue(c:XlsxSheetData["cells"][number]){
 if(c.formula!==undefined)return c.rawValue!==undefined&&c.rawValue!==""&&Number.isFinite(Number(c.rawValue))?Number(c.rawValue):0;
 if(c.type==="number"||c.type==="n")return Number(c.rawValue);
 if(c.type==="boolean")return c.rawValue==="1";
 return c.displayedValue??"";
}
export async function inspectFreeSheet(bytes:Uint8Array){
 if(!bytes.length||bytes.length>5*1024*1024)throw Error("工作簿大小超过 5 MB");
 const entries=listZipEntries(bytes),seen=new Set<string>();let main=0,root=0;
 for(const e of entries){
  if(seen.has(e.name)||e.name.includes("\\")||e.name.split("/").some(v=>v==="."||v==="..")||e.name.startsWith("/"))throw Error("无效压缩包");
  seen.add(e.name);
  if(e.name.endsWith("/")&&e.uncompressedSize===0)continue;
  if(!allowedPart.test(e.name))throw Error("含图表、图片、批注、嵌入对象或其他高级部件，暂不支持自由编辑");
  const x=utf8Text(await readZipEntryData(bytes,e));assertSafeOfficeXml(x);
  const parser=new SaxesParser({xmlns:true});
  parser.on("doctype",()=>{throw Error("不允许 DTD")});
  parser.on("opentag",t=>{
   const a=Object.fromEntries(Object.values(t.attributes).map(v=>[v.name,v.value]));
   if(e.name==="[Content_Types].xml"&&t.local==="Override"&&a.PartName==="/xl/workbook.xml"&&a.ContentType===mainType)main++;
   if(e.name.endsWith(".rels")&&t.local==="Relationship"){
    if(a.TargetMode?.toLowerCase()==="external")throw Error("含外部关系");
    if(e.name==="_rels/.rels"&&a.Type==="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"&&["xl/workbook.xml","/xl/workbook.xml"].includes(a.Target))root++;
   }
   if(t.uri!==ns)return;
   if(unsupported.has(t.local)&&!(t.local==="extLst"&&e.name==="xl/styles.xml")&&!(t.local==="workbookProtection"&&!Object.keys(a).length))throw Error("含受保护或未支持的高级工作簿功能："+t.local);
   if(t.local==="sheet"&&a.state&&a.state!=="visible")throw Error("含隐藏工作表，暂不支持自由编辑");
   if((t.local==="row"||t.local==="col")&&(a.hidden==="1"||a.hidden==="true"))throw Error("含隐藏行列，暂不支持自由编辑");
   if(e.name.startsWith("xl/worksheets/")){
    if(t.local==="c"&&a.r){const q=parseCellReference(a.r);if(!q||q.row>freeSheetRows||q.column>freeSheetCols)throw Error("单元格超出编辑范围");}
    if(t.local==="row"&&a.r&&Number(a.r)>freeSheetRows)throw Error("行超出编辑范围");
    if(t.local==="col"&&Number(a.max)>freeSheetCols)throw Error("列超出编辑范围");
    if(["mergeCell","dimension"].includes(t.local)&&a.ref)sizeRange(a.ref);
   }
  });
  parser.write(x).close();
 }
 if(main!==1||root!==1)throw Error("无法识别 XLSX 主工作簿");
 const book=await openXlsxWorkbook(bytes);
 if(book.date1904||book.omittedSheets||!book.sheets.length||book.sheets.length>freeSheetCount||book.sheets.some(s=>s.hidden))throw Error("不支持日历体系、隐藏工作表或超过 8 张表");
 const sheets:XlsxSheetData[]=[];let total=0,formulas=0;
 for(const s of book.sheets){
  const d=await book.readSheet(s,{cellLimit:freeSheetCells});
  total+=d.cells.length;formulas+=d.formulaCount;
  if(d.omittedCells||total>freeSheetCells||formulas>300||d.lastRow>freeSheetRows||d.lastColumn>freeSheetCols||d.protectedSheet)throw Error("工作簿超出自由编辑范围");
  for(const c of d.cells){
   if(c.formulaType||c.formulaRef||c.richText)throw Error("暂不支持共享/数组公式或富文本");
   if(c.formula!==undefined&&!localSheetFormula(c.formula))throw Error("暂不支持跨表引用、外部引用或高级公式");
   if(!["number","n","boolean","inline_string","shared_string","formula_string"].includes(c.type))throw Error("暂不支持此单元格类型");
   if((c.type==="n"||c.type==="number")&&c.numberFormat&&!/^(?:General|0(?:\.0+)?|#,##0(?:\.0+)?|0(?:\.0+)?%)$/i.test(c.numberFormat))throw Error("暂不支持日期或复杂数字格式");
   if(c.formula===undefined&&["n","number"].includes(c.type)&&!Number.isFinite(Number(c.rawValue)))throw Error("无效数字值");
  }
  for(const m of d.mergedRanges)sizeRange(m);
  sheets.push(d);
 }
 return sheets;
}
