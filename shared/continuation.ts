import {officePath} from "./reply-files";
export type Saved=[number,string];
const prefix="继续上次任务，保留已完成文件：";
const instruction="先读取并核对以上文件，只生成缺少的成果，不重建或覆盖已完成文件。";
const englishPrefix="Resume the previous task. Keep completed files: ";
const englishInstruction="Read and verify the files above. Create missing deliverables only. Never overwrite completed files.";
export function previous(text:string){
 const lines=text.split("\n");
 const en=lines[1]===englishInstruction;
 const start=en?englishPrefix:prefix;
 if((!en&&lines[1]!==instruction)||!lines[0].startsWith(start))return;
 try{
  const saved=lines[0].slice(start.length).split(en?", record ":"、记录 ").map((part,i)=>{
   const m=/^(\d+) · (".*")$/.exec(i?part:part.replace(en?/^record /:/^记录 /,""));
   if(!m)throw Error();
   return [Number(m[1]),JSON.parse(m[2])];
  });
  if(Array.isArray(saved)&&saved.length&&saved.length<=24&&saved.every(x=>Array.isArray(x)&&x.length===2&&Number.isSafeInteger(x[0])&&x[0]>=0&&typeof x[1]==="string"&&officePath(x[1])===x[1]))
    return {saved:saved as Saved[],original:lines.slice(2).join("\n")};
 }catch{}
}
export function continuePrompt(text:string,saved:Saved[],en=false){
 if(en)return [englishPrefix+saved.map(([t,path])=>"record "+t+" · "+JSON.stringify(path)).join(", "),englishInstruction,previous(text)?.original??text].join("\n");
 return [prefix+saved.map(([t,path])=>"记录 "+t+" · "+JSON.stringify(path)).join("、"),instruction,previous(text)?.original??text].join("\n");
}
export function missingFormats(text:string,paths:string[]){
 const formats=[["Word","docx",/word|docx|文字文档/i],["Excel","xlsx",/excel|xlsx|表格/i],["PowerPoint","pptx",/ppt|powerpoint|演示稿|幻灯片/i]] as const;
 const wanted=formats.filter(([, ,re])=>re.test((previous(text)?.original??text).split(/\n\n(?:参考文件|Reference files \()/)[0]));
 return wanted.length<2?[]:wanted.filter(([,ext])=>!paths.some(p=>p.toLowerCase().endsWith("."+ext))).map(([label])=>label);
}
