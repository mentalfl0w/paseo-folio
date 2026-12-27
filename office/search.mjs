import { signature } from "../shared/anchor.ts";
import { parentPort } from "node:worker_threads";
import { listZipEntries, zipEntryMap } from "./src/ooxml-package.ts";
import { extractOfficeOutline } from "./src/office-outline.ts";
import { openXlsxWorkbook } from "./src/xlsx-workbook.ts";
import { getDocument } from "pdfjs-dist/build/pdf.mjs";
import { WorkerMessageHandler } from "pdfjs-dist/build/pdf.worker.mjs";
globalThis.pdfjsWorker = { WorkerMessageHandler };
async function extract(bytes, ext, query) {
  let partial = false,
    matches = [],
    limit = 1000000;
  function add(location, value) {
    const text = value.replace(/\s+/g, " ").trim();
    limit -= text.length;
    const i = text.toLowerCase().indexOf(query);
    if (i >= 0) {
      matches.push({
        ...(ext==="docx"?{signature:signature(text)}:{}),
        location,
        excerpt:
          (i > 75 ? "…" : "") +
          text.slice(Math.max(0, i - 75), i + query.length + 100) +
          (text.length > i + query.length + 100 ? "…" : ""),
      });
      if(matches.length>=12){partial=true;return true;}
    }
    if (limit < 0) {
      partial = true;
      return true;
    }
    return false;
  }
  if (ext === "pdf") {
    const task = getDocument({
      data: bytes,
      isEvalSupported: false,
      useWorkerFetch: false,
      disableFontFace: true,
      disableAutoFetch: true,
    });
    try {
      const pdf = await task.promise;
      partial = pdf.numPages > 100;
      for (let i = 1; i <= Math.min(pdf.numPages, 100); i++) {
        const page = await pdf.getPage(i);
        const data = await page.getTextContent();
        if (
          add(
            "第 " + i + " 页",
            data.items.map((it) => it.str + (it.hasEOL ? " " : "")).join(""),
          )
        )
          break;
      }
    } finally {
      await task.destroy();
    }
  } else if (ext === "xlsx") {
    const book = await openXlsxWorkbook(bytes);
    partial = !!book.omittedSheets;
    outer: for (const sheet of book.sheets) {
      const data = await book.readSheet(sheet, { cellLimit: 30000 });
      partial ||= !!data.omittedCells;
      for (const c of data.cells)
        if (
          add(
            sheet.name + " · " + c.reference,
            [c.displayedValue ?? c.rawValue ?? "", c.formula || ""].join(" "),
          )
        )
          break outer;
    }
  } else if (ext === "docx" || ext === "pptx") {
    const doc = await extractOfficeOutline(
      ext,
      bytes,
      zipEntryMap(listZipEntries(bytes)),
      limit,
    );
    partial = doc.truncated;
    if (doc.kind === "docx")
      doc.paragraphs.some((p, i) => add("正文第 " + (i + 1) + " 段", p.text));
    else
      doc.slides.some((s, i) =>
        add("幻灯片 " + (i + 1), [s.title, ...s.bullets].join(" ")),
      );
  } else {
    const data = new TextDecoder("utf8", { fatal: true }).decode(bytes);
    if (data.includes("\0")) throw Error();
    data.split(/\r\n?|\n/).some((v, i) => add("第 " + (i + 1) + " 行", v));
  }
  const [first,...segments]=matches;
  return { partial, body:first?{...first,...(segments.length?{segments}:{})}:null };
}
// A numbered, bounded view of document content. An offset refers to fragments,
 // not bytes or guessed spreadsheet row counts.
async function readPage(bytes, ext, offset, count, budget=16000) {
  let partial=false, index=0, more=false;
  const items=[];
  const add=(location,value)=>{
    const text=String(value??"");
    // Split oversized paragraphs without silently dropping text.
    const chunks=[];
    if (!text.length) chunks.push("");
    for(let i=0;i<text.length;) {
      let end=Math.min(i+1100,text.length);
      if(end<text.length && /[\uD800-\uDBFF]/.test(text[end-1]))end--;
      chunks.push(text.slice(i,end));i=end;
    }
    for(let j=0;j<chunks.length;j++){
      if(index>=100000){partial=true;return true}
      if(index<offset){index++;continue}
      if(items.length>=count || budget<chunks[j].length+100){more=true;return true}
      items.push({location:location+(chunks.length>1?" · "+(j+1):""),text:chunks[j]});budget-=chunks[j].length+100;index++;
    }
    return false;
  };
  if(ext==="docx"||ext==="pptx"){
    const doc=await extractOfficeOutline(ext,bytes,zipEntryMap(listZipEntries(bytes)),1000000);
    partial=doc.truncated;
    if(doc.kind==="docx")doc.paragraphs.some((p,i)=>add("正文 "+(i+1)+(p.heading?" · 标题":""),p.text));
    else doc.slides.some((slide,i)=>add("幻灯片 "+(i+1),[slide.title,...slide.bullets].join("\n")));
  }else if(ext==="xlsx"){
    const book=await openXlsxWorkbook(bytes);
    partial=!!book.omittedSheets;
    outer: for(const sheet of book.sheets){
      if(add("工作表",sheet.name))break;
      const data=await book.readSheet(sheet,{cellLimit:30000});
      partial||=!!data.omittedCells;
      for(const c of data.cells){
        // Cached values are not recalculated by Folio. Formulas remain explicit.
        if(add(sheet.name+" · "+c.reference,JSON.stringify({value:c.displayedValue??c.rawValue??"",...(c.formula?{formula:c.formula}: {})})))break outer;
      }
    }
  }else if(ext==="pdf"){
    const task=getDocument({data:bytes,isEvalSupported:false,useWorkerFetch:false,disableFontFace:true,disableAutoFetch:true});
    try{
      const pdf=await task.promise;partial=pdf.numPages>100;
      for(let i=1;i<=Math.min(pdf.numPages,100);i++){
        const page=await pdf.getPage(i);const content=await page.getTextContent();
        const text=content.items.map(it=>it.str+(it.hasEOL?"\n":"")).join("");
        if(!text.trim())partial=true;
        if(add("第 "+i+" 页",text))break;
      }
    }finally{await task.destroy()}
  }else{
    const text=new TextDecoder("utf8",{fatal:true}).decode(bytes);
    if(text.includes("\0"))throw Error("非文本文件");
    text.split(/\r\n?|\n/).some((line,i)=>add("第 "+(i+1)+" 行",line));
  }
  return {items,partial,nextOffset:more?index:null};
}
parentPort.on("message", async ({ bytes, ext, query, mode, offset, limit }) => {
  try {
    parentPort.postMessage(mode==="compare"?await readPage(bytes,ext,0,10000,1300000):mode==="read"?await readPage(bytes,ext,offset,limit):await extract(bytes,ext,query));
  } catch {
    parentPort.postMessage((mode==="read"||mode==="compare")?{error:"无法提取此文件"}:{ partial: true, body: null });
  }
});
