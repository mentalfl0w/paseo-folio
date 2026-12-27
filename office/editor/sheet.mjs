// FortuneSheet is the interactive grid. This adapter only projects existing
// ordinary cell values; it never serializes its internal workbook model back.
import React from "react";
import {createRoot} from "react-dom/client";
import {Workbook} from "@fortune-sheet/react";
import {openXlsxWorkbook} from "../src/xlsx-workbook.ts";
import {plainValue as value,isPlainCell,coercePlain} from "../src/value-edit.ts";
const bytes=Uint8Array.from(atob(document.body.dataset.file||""),c=>c.charCodeAt(0));
const selector=document.querySelector("#sheets"),status=document.querySelector("#status"),container=document.querySelector("#grid");
const root=createRoot(container);
let workbook,origin,reference,baseline,active,editable,rows,cols,ready=false;
const publish=(value)=>window.parent.postMessage(value,"*");
const same=(a,b)=>a===b;
const key=(r,c)=>r+":"+c;
function projected(cell){
 if(!cell)return null;
 return cell.v??null;
}
async function show(sheet){
 ready=false;active=sheet;baseline=new Map();editable=new Map();status.textContent="正在读取工作表…";publish({kind:"sheet-changes",changes:[],blocked:false});selector.disabled=true;
 root.render(null);
 try{
  const d=await workbook.readSheet(sheet,{cellLimit:5000});
  if(d.omittedCells||d.lastRow>500||d.lastColumn>50||d.lastRow*d.lastColumn>20000)throw Error("表格超出值编辑范围（500 行、50 列、5000 个现有值）");
  rows=Math.max(18,d.lastRow+1);cols=Math.max(8,d.lastColumn+1);
  const data=[];
  for(const c of d.cells){
   const r=c.row-1,col=c.column-1,k=key(r,col),v=value(c);
   const normal=isPlainCell(c,d);
   baseline.set(k,v);
   if(normal)editable.set(k,{ref:c.reference,before:c.displayedValue??c.rawValue??""});
   data.push({r,c:col,v:{v,m:String(v),ct:{fa:typeof v==="string"?"@":"General",t:typeof v==="number"?"n":"s"},...(normal?{}:{bg:"#edf1f2",fc:"#718096"})}});
  }
  const columnlen={};
  for(const c of d.columns){
   const min=Number(c.min),max=Number(c.max),w=Number(c.width);
   if(Number.isFinite(w)&&w>0)for(let i=Math.max(0,min-1);i<Math.min(max,cols);i++)columnlen[i]=Math.max(124,Math.min(280,w*8));
  }
  origin={id:"folio-sheet",name:sheet.name,column:cols,row:rows,config:{columnlen},celldata:data};
  let instance=null;
  const hooks={
   beforeUpdateCell:(r,c,v)=>{
    const k=key(r,c);const ok=editable.has(k)&&coercePlain(typeof v==="object"&&v!==null?v.v:v,baseline.get(k))!==undefined&&!(v&&typeof v==="object"&&v.f);
    if(!ok)status.textContent="仅允许修改已有普通值；公式、合并区域、日期和空白单元格只读。";
    return ok;
   },
   beforePaste:()=>false,
   beforeAddSheet:()=>false,beforeDeleteSheet:()=>false,beforeUpdateSheetName:()=>false,
  };
  const onChange=()=>{
   if(!ready||!instance)return;
   collect(instance);
  };
  root.render(React.createElement(Workbook,{key:sheet.name,ref:(v)=>{instance=v;reference=v;},data:[origin],lang:"zh-CN",row:rows,column:cols,addRows:0,defaultRowHeight:28,defaultColWidth:120,defaultFontSize:13,showToolbar:false,showFormulaBar:true,showSheetTabs:false,cellContextMenu:[],headerContextMenu:[],sheetTabContextMenu:[],forceCalculation:false,hooks,onChange}));
  await new Promise(r=>setTimeout(r,400));
  ready=true;selector.disabled=false;try{reference?.setSelection([{row:[0,0],column:[0,0]}]);}catch{}status.textContent="双击已有普通单元格修改；灰色单元格只读。";publish({kind:"sheet-ready"});
 }catch(e){status.textContent=e instanceof Error?e.message:"无法进入编辑";publish({kind:"sheet-error",message:status.textContent});selector.disabled=false;}
}
function collect(instance){
 const s=instance.getSheet(),data=s.data||[];
 let changes=[],blocked=false;
 // Inspect the entire visible bounded grid, not just reported operation paths.
 for(let r=0;r<Math.max(rows,data.length);r++){
  const line=data[r]||[];
  for(let c=0;c<Math.max(cols,line.length);c++){
   const k=key(r,c),before=baseline.get(k)??null,cell=line[c],raw=projected(cell);
   if(same(raw,before)&&!cell?.f)continue;
   const e=editable.get(k),v=e?coercePlain(raw,before):undefined;
   if(!e||cell?.f||v===undefined){blocked=true;continue;}
   if(same(v,before))continue;
   changes.push({sheet:active.name,cell:e.ref,before:e.before,value:v});
  }
 }
 if(changes.length>20)blocked=true;
 selector.disabled=blocked||changes.length>0;
 status.textContent=blocked?"包含不支持的修改，撤销后再保存。":changes.length?changes.length+" 个值已修改，等待另存副本。":"双击已有普通单元格修改；灰色单元格只读。";
 publish({kind:"sheet-changes",changes:changes.slice(0,20),blocked});
}
window.addEventListener("message",e=>{if(e.data?.kind==="sheet-collect"&&ready&&reference)collect(reference)});
(async()=>{
 try{
  workbook=await openXlsxWorkbook(bytes);
  if(workbook.omittedSheets)throw Error("工作表超出读取范围");
  const visible=workbook.sheets.filter(s=>!s.hidden);
  if(!visible.length)throw Error("没有可编辑的可见工作表");
  for(const s of visible){const opt=document.createElement("option");opt.value=s.name;opt.textContent=s.name;selector.append(opt);}
  selector.onchange=()=>show(visible.find(s=>s.name===selector.value));
  await show(visible[0]);
 }catch(e){status.textContent=e.message;publish({kind:"sheet-error",message:e.message});}
})();
