import { inspectWordBody,planWordEdits } from "./word-copy";
import { escapeXml } from "./ooxml-package";
import type { Change } from "../../shared/version-diff";

// Structural edits are allowed only for plain top-level paragraphs. The AI
// contributes text, never relationships, drawing nodes or formatting XML.
export function mergeWord(xml:string,selected:Change[]){
 const edits=selected.flatMap(({before,after})=>before&&after?[{before:before.text,after:after.text}]:[]);
 const replaced=edits.length?planWordEdits(xml,edits):xml;
 if(edits.length===selected.length)return replaced;
 const {body,paragraphs}=inspectWordBody(replaced);
 const paragraphsOnly=body.children.filter(n=>n.uri===body.uri&&n.local==="p");
 if(paragraphsOnly.length!==paragraphs.length||body.children.some(n=>n.uri!==body.uri||!["p","sectPr"].includes(n.local)))throw Error("正文结构复杂");
 const rows=paragraphsOnly.map((p,i)=>({p,text:paragraphs[i]})).filter(x=>x.text.trim());
 const splices:{at:number;end:number;text:string}[]=[];
 const inserts=new Map<number,string>();
 for(const {before,after,insertAt} of selected){
   if(before&&after)continue;
   if(before){
     const index=Number(/^正文 (\d+)(?: · 标题)?$/.exec(before.location)?.[1])-1;
     const row=rows[index];
     if(!row||row.text!==before.text||rows.filter(x=>x.text===before.text).length!==1)throw Error("段落不唯一");
     const p=row.p;
     const end=p.end+p.name.length+3;
     if(p.opaque||p.children.some(n=>n.uri!==body.uri||!["pPr","r"].includes(n.local)||
       (n.local==="r"&&n.children.some(c=>c.uri!==body.uri||!["rPr","t"].includes(c.local))))||
       /(?:sectPr|drawing|object|fldChar|Change|<\/[^>]*?ins>)/.test(replaced.slice(p.open,end)))throw Error("无法安全删除");
     splices.push({at:p.open,end,text:""});
   }else if(after&&insertAt!==undefined){
     if(!rows.length||insertAt>rows.length||!after.text.trim()||/[\x00-\x1f]/.test(after.text))throw Error("无法插入");
     const last=rows[rows.length-1].p;
     const at=rows[insertAt]?.p.open??last.end+last.name.length+3;
     inserts.set(at,(inserts.get(at)||"")+'<w:p xmlns:w="'+body.uri+'"><w:r><w:t xml:space="preserve">'+escapeXml(after.text)+'</w:t></w:r></w:p>');
   }else throw Error("无效改动");
 }
 for(const [at,text] of inserts)splices.push({at,end:at,text});
 let result=replaced;
 for(const {at,end,text} of splices.sort((a,b)=>b.at-a.at||b.end-a.end))result=result.slice(0,at)+text+result.slice(end);
 if(!inspectWordBody(result).paragraphs.some(p=>p.trim()))throw Error("不能删除全部正文");
 return result;
}
