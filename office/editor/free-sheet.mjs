import {gridTheme} from "../editor-theme.mjs";
// FortuneSheet supplies the editor; FortuneExcel supplies XLSX import/export.
// Folio normalizes a small set of typed fields and enforces a bounded contract.
import React from "react";
import {createRoot} from "react-dom/client";
import {Workbook} from "@fortune-sheet/react";
import {transformExcelToFortune,transformFortuneToExcel} from "@corbe30/fortune-excel";
import {inspectFreeSheet,sheetCellValue,localSheetFormula,freeSheetRows,freeSheetCols} from "../src/free-sheet.ts";
import {columnLetters} from "../src/xlsx-workbook.ts";
const bytes=Uint8Array.from(atob(document.body.dataset.file||""),c=>c.charCodeAt(0)),status=document.querySelector("#status"),grid=document.querySelector("#grid");
const root=createRoot(grid),ref={current:null};
let origin,baseline,ready=false,locked=null,exporting=false,scheduled=false;
const position=gridTheme("sheet");
const publish=m=>parent.postMessage(m,"*");
function display(v,format){
 if(typeof v!=="number")return typeof v==="boolean"?(v?"TRUE":"FALSE"):String(v??"");
 if(!format||format==="General")return String(v);
 const decimals=format.match(/\.(0+)/)?.[1].length||0;
 return new Intl.NumberFormat("en-US",{useGrouping:format.includes(","),minimumFractionDigits:decimals,maximumFractionDigits:decimals,style:format.endsWith("%")?"percent":"decimal"}).format(v);
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const notice=s=>{status.textContent=s};
function typed(c){
 const v={...c};
 if(v.f){
  if(!localSheetFormula(v.f)||typeof v.v!=="number"&&!Number.isFinite(Number(v.v))||v.v===null||v.v==="")throw Error("公式无法安全计算或属于未支持范围");
  v.v=Number(v.v);if(!Number.isFinite(v.v))throw Error("公式计算错误");
  v.ct={fa:v.ct?.fa||"General",t:"n"};
 }else if(v.v!==undefined&&v.v!==null){
  if(v.ct?.t==="n"&&v.v!==""&&Number.isFinite(Number(v.v)))v.v=Number(v.v);
  if(typeof v.v==="number"){if(!Number.isFinite(v.v))throw Error("无效数值");v.ct={fa:v.ct?.t==="n"?v.ct.fa||"General":"General",t:"n"};}
  else if(typeof v.v==="boolean")v.ct={fa:"General",t:"b"};
  else if(typeof v.v==="string")v.ct={fa:"General",t:"s"};
  else throw Error("暂不支持该单元格类型");
 }
 return v;
}
function sheetData(){
 const ss=ref.current?.getAllSheets();if(!ss||ss.length!==origin.length||ss.some((s,i)=>s.name!==origin[i].info.name||s.hide))throw Error("暂不支持新建、删除、重命名或隐藏工作表");
 return ss.map(s=>{
  if(s.row>freeSheetRows||s.column>freeSheetCols||s.data?.length>freeSheetRows||s.data?.some(row=>row.length>freeSheetCols))throw Error("表格超出编辑范围");
  return {...s,data:(s.data||[]).map(row=>row.map(c=>c?typed(c):null))};
 });
}
function valueSnapshot(sheets){
 return JSON.stringify(sheets.map(s=>({name:s.name,cells:(s.data||[]).flatMap((row,r)=>row.flatMap((c,k)=>!c||(!c.f&&(c.v===null||c.v===undefined||c.v===""))?[]:[[r,k,c.f||null,c.f?null:c.v]]))})));
}
function signature(){return JSON.stringify(ref.current.getAllSheets().map(s=>({name:s.name,data:s.data,config:s.config})))}
function changed(){
 if(!ready||locked||scheduled)return;scheduled=true;
 setTimeout(()=>{scheduled=false;if(!ready||locked)return;const dirty=signature()!==baseline;publish({kind:"sheet-free-dirty",dirty});notice(dirty?"有未保存改动 · 按 Enter 提交单元格":"双击单元格编辑；可在公式栏输入本表公式");},80);
}
async function recalc(){
 const ss=ref.current.getAllSheets(),active=ref.current.getSheet().id;
 // The upstream calculateFormula writes through currentSheetId. Never call it
 // for an inactive sheet (verified it can overwrite unrelated cells).
 for(const s of ss){
  if(!s.data?.some(row=>row.some(c=>c?.f)))continue;
  ref.current.activateSheet({id:s.id});await delay(180);
  ref.current.calculateFormula(s.id);await delay(250);
 }
 ref.current.activateSheet({id:active});await delay(160);
}
function sourceCheck(ss,expected){
 for(let i=0;i<expected.length;i++)for(const c of expected[i].cells){
  const v=ss[i].data?.[c.row-1]?.[c.column-1];
  if(c.formula!==undefined){if(v?.f?.replace(/^=/,"")!==c.formula)throw Error("公式导入不一致");}
  else if(v?.v!==sheetCellValue(c))throw Error("数值导入不一致："+c.reference);
 }
}
function checkExport(model,parsed){
 if(model.length!==parsed.length)throw Error("导出工作表数量不一致");
 for(let i=0;i<model.length;i++){
  const s=model[i],p=parsed[i],expected=new Map();
  for(let r=0;r<s.data.length;r++)for(let c=0;c<s.data[r].length;c++){
   const v=s.data[r][c];if(v&&(v.f||v.v!==undefined&&v.v!==null&&v.v!==""))expected.set(columnLetters(c+1)+(r+1),v);
  }
  if(s.name!==p.info.name)throw Error("导出工作表名称变化");
  for(const c of p.cells){
   const v=expected.get(c.reference);
   if(!v){if(c.displayedValue!=="")throw Error("导出包含非预期单元格");continue;}
   if(c.formula!==undefined){if(c.formula!==v.f?.replace(/^=/,"")||Number(c.rawValue)!==v.v)throw Error("导出公式不一致："+c.reference);}
   else if(v.f||sheetCellValue(c)!==v.v)throw Error("导出单元格内容不一致："+c.reference);
   expected.delete(c.reference);
  }
  if(expected.size)throw Error("导出遗漏单元格");
  const ranges=Object.values(s.config?.merge||{}).map(m=>columnLetters(m.c+1)+(m.r+1)+":"+columnLetters(m.c+m.cs)+(m.r+m.rs)).sort();
  if(JSON.stringify(ranges)!==JSON.stringify([...p.mergedRanges].sort()))throw Error("导出合并区域不一致");
 }
}
window.addEventListener("message",async e=>{
 const m=e.data;if(e.source!==parent||!m||typeof m.id!=="string"||m.id.length>80)return;
 if(m.kind==="sheet-free-release"&&locked===m.id){locked=null;grid.inert=false;changed();return;}
 if(m.kind==="sheet-free-saved"&&locked===m.id){notice("已保存副本 · 原件保持不变");return;}
 if(m.kind!=="sheet-free-export"||!ready||locked||exporting)return;
 exporting=true;locked=m.id;grid.inert=true;notice("正在计算并导出 XLSX…");
 try{
  const before=valueSnapshot(sheetData());await recalc();const model=sheetData();
  if(valueSnapshot(model)!==before)throw Error("重新计算导致非公式内容变化，已停止保存");
  const blob=await transformFortuneToExcel({current:{getAllSheets:()=>model}},"xlsx",false);
  const output=new Uint8Array(await blob.arrayBuffer());
  const parsed=await inspectFreeSheet(output);checkExport(model,parsed);
  let raw="";for(let i=0;i<output.length;i+=8192)raw+=String.fromCharCode(...output.subarray(i,i+8192));
  if(locked===m.id){notice("导出完成，等待保存");publish({kind:"sheet-free-exported",id:m.id,data:btoa(raw)});}
 }catch(error){if(locked===m.id){locked=null;grid.inert=false;notice("未导出："+String(error.message||error).slice(0,120));publish({kind:"sheet-free-export-error",id:m.id,text:String(error.message||error).slice(0,200)});}}
 finally{exporting=false;}
});
(async()=>{
 try{
  origin=await inspectFreeSheet(bytes);let imported;
  await transformExcelToFortune(new File([bytes],"workbook.xlsx"),s=>imported=s,()=>{},{current:null});
  if(!imported||imported.length!==origin.length)throw Error("转换器未完整导入工作表");
  for(let i=0;i<imported.length;i++){
   const s=imported[i],d=origin[i];if(s.name!==d.info.name)throw Error("工作表名称不一致");
   s.status=i===0?1:0;s.order=i;s.luckysheet_select_save=[{row:[0,0],column:[0,0]}];s.luckysheet_selection_range=[{row:[0,0],column:[0,0]}];s.row=Math.min(freeSheetRows,Math.max(30,d.lastRow+5));s.column=Math.min(freeSheetCols,Math.max(12,d.lastColumn+4));
   const map=new Map(s.celldata.map(x=>[x.r+":"+x.c,x]));
   for(const c of d.cells){
    let x=map.get((c.row-1)+":"+(c.column-1));
    if(!x){x={r:c.row-1,c:c.column-1,v:{}};s.celldata.push(x);}
    const v=x.v;v.v=sheetCellValue(c);v.m=display(v.v,c.numberFormat);
    if(c.formula!==undefined){v.f="="+c.formula;v.ct={fa:c.numberFormat||"General",t:"n"};}
    else if(typeof v.v==="number")v.ct={fa:c.numberFormat||"General",t:"n"};
    else if(typeof v.v==="boolean")v.ct={fa:"General",t:"b"};
    else v.ct={fa:"General",t:"s"};
   }
  }
  const hooks={
   afterSelectionChange:(_,range)=>{
    if(!range?.row||!range?.column){position("");return}
    const [top,bottom]=range.row,[left,right]=range.column;
    const start=columnLetters(left+1)+(top+1);
    position(top===bottom&&left===right?"单元格 "+start:start+" – "+columnLetters(right+1)+(bottom+1));
   },
   beforeUpdateCell:(r,c,v)=>{
    const formula=typeof v==="string"&&v.startsWith("=")?v:v?.f;
    if(formula&&!localSheetFormula(formula)){notice("仅支持本工作表的普通算术和基本聚合公式");return false;}
    return r<freeSheetRows&&c<freeSheetCols;
   },
   beforePaste:()=>false,beforeAddSheet:()=>false,beforeDeleteSheet:()=>false,beforeUpdateSheetName:()=>false
  };
  root.render(React.createElement(Workbook,{ref,data:imported,lang:"zh-CN",row:30,column:12,addRows:0,defaultRowHeight:24,defaultColWidth:110,defaultFontSize:12,showToolbar:true,showFormulaBar:true,showSheetTabs:true,forceCalculation:false,toolbarItems:["undo","redo","|","font","font-size","bold","italic","underline","|","font-color","background","border","merge-cell","|","horizontal-align","vertical-align","text-wrap","|","percentage-format","number-decrease","number-increase"],cellContextMenu:[],headerContextMenu:[],sheetTabContextMenu:[],hooks,onChange:changed}));
  await delay(750);if(!ref.current)throw Error("电子表格组件未就绪");
  sourceCheck(sheetData(),origin);await recalc();sourceCheck(sheetData(),origin);ref.current.setSelection([{row:[0,0],column:[0,0]}]);await delay(200);
  baseline=signature();ready=true;notice("双击单元格编辑；可在公式栏输入本表公式");publish({kind:"sheet-free-ready"}); 
 }catch(error){notice("无法进入自由编辑："+String(error.message||error).slice(0,160));publish({kind:"sheet-free-error",text:String(error.message||error).slice(0,200)});}
})();
