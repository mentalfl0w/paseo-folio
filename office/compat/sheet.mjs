import {read,utils} from 'xlsx';
import {add,main,nav,run} from './view.mjs';
run(bytes=>{
 const book=read(bytes,{type:'array',sheetRows:501,cellHTML:false,cellFormula:false});
 const names=book.SheetNames.filter((_,i)=>!book.Workbook?.Sheets?.[i]?.Hidden);
 if(!names.length)throw Error();
 function show(sheet,button){
  main.replaceChildren();
  for(const el of nav.children)el.className=el===button?'current':'';
  const range=utils.decode_range(sheet['!ref']||'A1');
  const last=Math.min(range.e.r,range.s.r+499),end=Math.min(range.e.c,range.s.c+49);
  if(sheet['!fullref']||last<range.e.r||end<range.e.c)add(main,'small','仅显示前 500 行、50 列以内的内容');
  const table=add(main,'table'),head=add(table,'thead'),tr=add(head,'tr');
  add(tr,'th','');
  for(let c=range.s.c;c<=end;c++)add(tr,'th',utils.encode_col(c));
  const body=add(table,'tbody');
  const spans=new Map();
  let remaining=25000;
  for(const {s,e} of sheet['!merges']||[]){
   if(s.r>last||s.c>end||s.r<range.s.r||s.c<range.s.c)continue;
   const rows=Math.min(e.r,last)-s.r+1,cols=Math.min(e.c,end)-s.c+1;
   if(rows<1||cols<1||(remaining-=rows*cols)<0)break;
   for(let i=0;i<rows;i++)for(let j=0;j<cols;j++)
    spans.set((s.r+i)*16384+s.c+j,i||j?null:{rows,cols});
  }
  for(let r=range.s.r;r<=last;r++){
   const row=add(body,'tr');add(row,'th',r+1);
   for(let c=range.s.c;c<=end;c++){
    const cell=sheet[utils.encode_cell({r,c})];
    const span=spans.get(r*16384+c);
    if(span===null)continue;
    const td=add(row,'td',cell?utils.format_cell(cell):'');
    if(span){td.rowSpan=span.rows;td.colSpan=span.cols;}
    if(cell?.t==='n')td.className='number';
   }
  }
 }
 for(const name of names){
  const button=add(nav,'button',name);
  button.onclick=()=>show(book.Sheets[name],button);
 }
 nav.firstChild.click();
});
