// Generation uses the upstream JS engines rather than maintaining serialized OOXML templates.
// Only declarative, validated Folio specs enter these functions.
import PptxGenJS from "pptxgenjs";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from "docx";
import ExcelJS from "exceljs";

const palette={foreground:"163B32",body:"23332E",accent:"126456",line:"D6E4DF",paper:"FFFFFF"};
const text=v=>String(v).replace(/\r\n|\r|\n/g," ");
const run=(value,options={})=>new TextRun({text:value,font:{ascii:"Arial",hAnsi:"Arial",eastAsia:"Microsoft YaHei"},...options});
const paras=(value,heading)=>String(value).split(/\r\n|\r|\n/g).map(v=>new Paragraph({
  ...(heading?{heading}:{}),
  children:[run(v)],
}));
export async function generateWord(spec){
 const doc=new Document({
  creator:"Folio",
  title:spec.title,
  styles:{
   default:{
    document:{run:{font:"Arial",size:24,color:palette.body},paragraph:{spacing:{after:150,line:360}}},
    title:{run:{size:42,bold:true,color:palette.foreground},paragraph:{spacing:{after:280}}},
    heading1:{run:{size:30,bold:true,color:palette.foreground},paragraph:{spacing:{before:230,after:120}}},
   },
  },
  sections:[{
   properties:{page:{size:{width:11906,height:16838},margin:{top:1200,bottom:1200,left:1320,right:1320}}},
   children:[
    ...paras(spec.title,HeadingLevel.TITLE),
    ...spec.blocks.flatMap(b=>paras(b.text,b.kind==="heading"?HeadingLevel.HEADING_1:undefined)),
   ],
  }],
 });
 return new Uint8Array(await Packer.toBuffer(doc));
}
export async function generateSpreadsheet(spec){
 const workbook=new ExcelJS.Workbook();
 workbook.creator="Folio";
 workbook.calcProperties.fullCalcOnLoad=true;
 for(const item of spec.sheets){
  // Excel's sheet name rules are exact; never let a library truncate names or
  // silently change an agent's requested sheet identifier.
  if(!item.name.trim()||/[\[\]:*?\/\\]/.test(item.name)||/^'|'$/.test(item.name)||item.name.length>31||workbook.worksheets.some(w=>w.name.toLowerCase()===item.name.toLowerCase()))throw Error("无效或重复的 Excel 工作表名称");
  const ws=workbook.addWorksheet(item.name);
  const width=Math.max(...item.rows.map(x=>x.length));
  ws.columns=Array.from({length:width},(_,i)=>({width:Math.min(42,Math.max(13,...item.rows.slice(0,200).map(row=>typeof row[i]==="string"?[...row[i]].length*1.65+3:12)))}));
  for(const [rowIdx,values] of item.rows.entries()){
   const row=ws.getRow(rowIdx+1);
   for(const [colIdx,value] of values.entries()){
    const cell=row.getCell(colIdx+1);
    cell.value=value&&typeof value==="object"?{formula:value.formula.replace(/^=/,"")}:value;
    cell.font={name:"Arial",size:11,color:{argb:"FF23332E"},bold:rowIdx===0};
    cell.alignment={vertical:"middle",wrapText:true};
    if(rowIdx===0)cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFE1EEE9"}};
   }
   row.height=rowIdx===0?25:23;
  }
 }
 return new Uint8Array(await workbook.xlsx.writeBuffer());
}
export async function generatePresentation(spec){
 const ppt=new PptxGenJS();
 ppt.layout="LAYOUT_WIDE"; ppt.author="Folio";ppt.title=spec.slides[0].title; ppt.lang="zh-CN";
 ppt.theme={headFontFace:"Microsoft YaHei",bodyFontFace:"Microsoft YaHei",lang:"zh-CN"};
 for(const slideSpec of spec.slides){
  const slide=ppt.addSlide();
  slide.background={color:palette.paper};
  // Keep Folio's simple document theme, not a hand-authored OOXML template.
  slide.addShape(ppt.ShapeType.rect,{x:.56,y:.54,w:.12,h:1.02,line:{color:palette.accent,transparency:100},fill:{color:palette.accent}});
  slide.addText(text(slideSpec.title),{x:.85,y:.52,w:11.65,h:1.06,fontFace:"Microsoft YaHei",fontSize:slideSpec.title.length>32?25:32,bold:true,color:palette.foreground,margin:0,breakLine:false,fit:"shrink",valign:"mid"});
  slide.addShape(ppt.ShapeType.rect,{x:.85,y:1.77,w:11.6,h:.025,line:{color:palette.line,transparency:100},fill:{color:palette.line}});
  slideSpec.bullets.forEach((bullet,i)=>{
   slide.addText("• "+text(bullet),{x:.92,y:2.00+i*.88,w:11.55,h:.82,fontFace:"Microsoft YaHei",fontSize:bullet.length>52?19:22,color:palette.body,margin:0,fit:"shrink",valign:"mid"});
  });
 }
 return new Uint8Array(await ppt.write({outputType:"uint8array",compression:true}));
}
