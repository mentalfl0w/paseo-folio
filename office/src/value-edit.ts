import {parseRange,type XlsxCell,type XlsxSheetData} from "./xlsx-workbook";
export type PlainValue=string|number|boolean|null;
export function plainValue(c:XlsxCell):PlainValue {
 if(c.formula!==undefined||c.formulaType)return "公式: ="+(c.formula||"（共享公式）");
 if(c.type==="number"&&c.rawValue!==undefined&&c.rawValue===c.displayedValue&&Number.isFinite(Number(c.rawValue)))return Number(c.rawValue);
 if(c.type==="boolean")return c.rawValue==="1";
 return c.displayedValue??c.rawValue??"";
}
export function validPlain(v:unknown):v is PlainValue{
 return v===null||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e15||typeof v==="string"&&v.length<=1024&&!v.startsWith("=")&&!/[\x00-\x1f\uFFFE\uFFFF]/.test(v);
}
export function isPlainCell(c:XlsxCell,d:XlsxSheetData):boolean{
 const v=plainValue(c);
 return !d.protectedSheet&&!c.richText&&c.formula===undefined&&!c.formulaType&&["number","shared_string","inline_string","boolean"].includes(c.type)&&validPlain(v)&&
   (c.type!=="number"||typeof v==="number")&&
   (c.type!=="number"||!c.numberFormat||/^(General|0(?:\.0+)?|#,##0(?:\.0+)?)$/i.test(c.numberFormat))&&
   ![...d.mergedRanges,...d.cells.flatMap(x=>x.formulaRef?[x.formulaRef]:[])].some(ref=>{const m=parseRange(ref);return !!m&&c.row>=m.firstRow&&c.row<=m.lastRow&&c.column>=m.firstColumn&&c.column<=m.lastColumn;});
}
export function coercePlain(v:unknown,origin:PlainValue):PlainValue|undefined{
 if(v===null||v==="")return null;
 if(typeof origin==="number"){
  if(typeof v==="string"&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)){v=Number(v);}
  if(typeof v!=="number")return undefined;
 }else if(typeof origin==="boolean"){
  if(typeof v==="string"&&/^(TRUE|FALSE)$/i.test(v))v=v.toUpperCase()==="TRUE";
  if(typeof v!=="boolean")return undefined;
 }else if(typeof v!=="string")v=String(v);
 return validPlain(v)?v:undefined;
}
