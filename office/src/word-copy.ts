import {SaxesParser} from "saxes";
import {assertSafeOfficeXml,escapeXml,decodedXmlValue} from "./ooxml-package";
import type {WordEdit} from "../../shared/word-review";
const W="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const XML="http://www.w3.org/XML/1998/namespace";
type Node={name:string;local:string;uri:string;children:Node[];open:number;start:number;end:number;text:string;preserve:boolean;selfClosing:boolean;opaque:boolean};
type Range={text:string;start:number;end:number;preserve:boolean;safe:boolean};
export function inspectWordBody(xml:string){
 assertSafeOfficeXml(xml);
 const parser=new SaxesParser({xmlns:true}),stack:Node[]=[],roots:Node[]=[];
 parser.on("opentag",t=>{
  const n:Node={name:t.name,local:t.local,uri:t.uri,children:[],open:xml.lastIndexOf("<",parser.position-1),start:parser.position,end:parser.position,text:"",preserve:Object.values(t.attributes).some(a=>a.uri===XML&&a.local==="space"&&a.value==="preserve"),selfClosing:t.isSelfClosing,opaque:false};
  (stack.at(-1)?.children??roots).push(n);stack.push(n);
 });
 parser.on("text",text=>{const n=stack.at(-1);if(n)n.text+=text;});
 for(const type of ["comment","cdata","processinginstruction"] as const)parser.on(type,()=>{if(stack.length)stack[stack.length-1].opaque=true});
 parser.on("doctype",()=>{throw Error("不允许 DTD")});
 parser.on("closetag",t=>{
  const n=stack.pop()!;
  if(!t.isSelfClosing){n.end=parser.position-t.name.length-3;if(xml.slice(n.end,parser.position)!=="</"+t.name+">"){n.opaque=true;}}
 });
 parser.write(xml).close();
 if(roots.length!==1||roots[0].uri!==W||roots[0].local!=="document")throw Error("无法识别 Word 文档");
 const body=roots[0].children.filter(n=>n.uri===W&&n.local==="body");
 if(body.length!==1)throw Error("无法识别 Word 正文");
 const ranges:Range[]=[],paragraphs:string[]=[];
 const is=(n:Node,name:string)=>n.uri===W&&n.local===name;
 const plainChildren=(n:Node,names:string[])=>!n.opaque&&n.children.every(x=>x.uri===W&&names.includes(x.local));
 function walk(n:Node,anc:Node[]){
  if(is(n,"p")){
   const runs:Node[]=[];
   function texts(q:Node){if(is(q,"t"))runs.push(q);else q.children.forEach(texts)}
   texts(n);paragraphs.push(runs.map(q=>q.text).join(""));
  }
  if(is(n,"t")){
   const para=anc.at(-2),run=anc.at(-1);
   const safe=anc.length===3&&is(anc[0],"body")&&!!para&&is(para,"p")&&!!run&&is(run,"r")&&
    plainChildren(para,["pPr","r"])&&plainChildren(run,["rPr","t"])&&
    !n.selfClosing&&!n.opaque&&!n.children.length&&n.end>=n.start&&
    !xml.slice(n.start,n.end).includes("<")&&decodedXmlValue(xml.slice(n.start,n.end))===n.text;
   ranges.push({text:n.text,start:n.start,end:n.end,preserve:n.preserve,safe});
  }
  n.children.forEach(q=>walk(q,[...anc,n]));
 }
 walk(body[0],[]);
 return {ranges,paragraphs,body:body[0]};
}
function count(text:string,needle:string){let n=0,idx=-1;while((idx=text.indexOf(needle,idx+1))>=0)n++;return n}
export function planWordEdits(xml:string,edits:WordEdit[]){
 const {ranges,paragraphs}=inspectWordBody(xml);const planned=new Map<Range,{start:number,end:number,after:string}[]>();
 if(!Array.isArray(edits)||edits.length<1||edits.length>12)throw Error("单次最多 12 项正文改动");
 for(const e of edits){
  if(typeof e.before!=="string"||typeof e.after!=="string"||!e.before.trim()||!e.after.trim()||e.before===e.after||e.before.length>1500||e.after.length>1500||/[\x00-\x1f\uFFFE\uFFFF]/.test(e.before+e.after)||Array.from(e.before+e.after).some(c=>c.length===1&&/[\uD800-\uDFFF]/.test(c)))throw Error("只支持不同的单段普通文本");
  if(paragraphs.reduce((n,p)=>n+count(p,e.before),0)!==1)throw Error("原文不唯一或已变化");
  const hits=ranges.filter(r=>r.text.includes(e.before));
  if(hits.length!==1||!hits[0].safe||count(hits[0].text,e.before)!==1)throw Error("原文跨格式、在表格/域/控件中，或不在普通正文");
  const r=hits[0],start=r.text.indexOf(e.before),end=start+e.before.length,list=planned.get(r)??[];
  if(list.some(p=>start<p.end&&end>p.start))throw Error("修改区域重叠");
  list.push({start,end,after:e.after});planned.set(r,list);
 }
 const replacements=[...planned].map(([r,list])=>{
  let next=r.text;for(const e of list.sort((a,b)=>b.start-a.start))next=next.slice(0,e.start)+e.after+next.slice(e.end);
  if(!r.preserve&&(/^\s|\s$/.test(next)))throw Error("无法保留边缘空白");
  return {start:r.start,end:r.end,text:escapeXml(next)};
 }).sort((a,b)=>b.start-a.start);
 let out=xml;for(const r of replacements)out=out.slice(0,r.start)+r.text+out.slice(r.end);
 inspectWordBody(out);
 return out;
}
