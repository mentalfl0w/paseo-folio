// Parse a bounded DOCX main part, splice changed runs only. No DOM serialization.
import {SaxesParser} from "saxes";
import {diffArrays} from "diff";
import {listZipEntries,readZipEntryData,utf8Text,utf8Bytes,buildZip,escapeXml,assertSafeOfficeXml} from "./ooxml-package";
const W="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
type Node={name:string;start:number;inner:number;close:number;end:number;children:Node[];parent?:Node;text:string;attrs:Record<string,string>;opaque?:boolean};
type Patch={start:number;end:number;value:string};
function parse(xml:string){
 assertSafeOfficeXml(xml);
 const parser=new SaxesParser({xmlns:true}),stack:Node[]=[],nodes:Node[]=[];
 parser.on("opentag",t=>{
   const start=xml.lastIndexOf("<",parser.position-1);
   const node:Node={name:t.uri===W?t.local:"",start,inner:parser.position,close:parser.position,end:parser.position,
    parent:stack.at(-1),children:[],text:"",attrs:{}};
   for(const a of Object.values(t.attributes)){
     if(a.uri===W)node.attrs[a.local]=a.value;
     if(a.name.startsWith("xmlns")&&!(a.name==="xmlns:w"&&a.value===W))node.opaque=true;
   }
   node.parent?.children.push(node);nodes.push(node);stack.push(node);
 });
 parser.on("text",s=>{const n=stack.at(-1);if(n)n.text+=s});
 for(const type of ["comment","processinginstruction","cdata"] as const)parser.on(type,()=>{const n=stack.at(-1);if(n)n.opaque=true});
 parser.on("doctype",()=>{throw Error("DTD")});
 parser.on("closetag",t=>{
   const n=stack.pop()!;n.end=parser.position;
   if(!t.isSelfClosing){
     n.close=xml.lastIndexOf("</",n.end-1);
     if(n.close<n.inner)throw Error("Invalid close tag");
   }
 });
 parser.write(xml).close();
 return nodes;
}
function splice(xml:string,patches:Patch[]){
 let edge=xml.length;
 for(const p of patches.sort((a,b)=>b.start-a.start)){
  if(p.end>edge||p.start<0||p.start>p.end)throw Error("Overlapping edits");
  xml=xml.slice(0,p.start)+p.value+xml.slice(p.end);edge=p.start;
 }
 return xml;
}
const text=(node:Node):string=>["t","delText"].includes(node.name)?node.text:node.children.map(text).join("");
function plain(run:Node,tag:string){
 return run.name==="r"&&!run.opaque&&run.children.every(n=>n.name==="rPr"||n.name===tag&&!n.children.length&&!n.opaque)&&run.children.some(n=>n.name===tag);
}
function history(xml:string,nodes:Node[]){
 const rows:{parts:Node[];author:string;date:string;before:string;after:string;editable:boolean;kind:string}[]=[];
 for(const n of nodes){
  if(!["del","ins","moveFrom","moveTo","rPrChange","pPrChange","tblPrChange","sectPrChange"].includes(n.name))continue;
  const del=n.name==="del",author=n.attrs.author||"",date=n.attrs.date||"";
  const editable=(del||n.name==="ins")&&n.parent?.name==="p"&&!n.opaque&&n.children.length>0&&
   n.children.every(r=>plain(r,del?"delText":"t")&&!r.children.some(c=>c.name==="rPr"&&/Change/.test(xml.slice(c.start,c.end))))&&
   ["body","tc"].includes(n.parent.parent?.name||"")&&(!del||n.children.every(r=>r.children.filter(c=>c.name==="delText").every(t=>xml.startsWith("<w:delText",t.start))));
  const last=rows.at(-1);
  if(editable&&!del&&last?.editable&&last.parts.length===1&&last.parts[0].name==="del"&&last.parts[0].parent===n.parent&&
    last.author===author&&last.date===date&&!xml.slice(last.parts[0].end,n.start).trim()){
    last.parts.push(n);last.after=text(n);last.kind="replace";
  }else rows.push({parts:[n],author,date,kind:n.name,editable,before:del||n.name==="moveFrom"?text(n):"",after:n.name==="ins"||n.name==="moveTo"?text(n):""});
 }
 return rows;
}
function resolve(xml:string,nodes:Node[],choices:(boolean|null)[]){
 const rows=history(xml,nodes),patches:Patch[]=[];
 if(rows.length!==choices.length||!choices.some(v=>v!==null))throw Error("Stale review");
 rows.forEach(({parts,editable},i)=>{
   const accept=choices[i];if(accept===null)return;
   if(!editable)throw Error("Unsupported revision");
   for(const n of parts){
     const keep=(n.name==="ins")===accept;
     let value=keep?xml.slice(n.inner,n.close):"";
     if(keep&&n.name==="del")value=value.replace(/<(\/?w:)delText(?=[\s/>])/g,"<$1t");
     patches.push({start:n.start,end:n.end,value});
   }
 });
 return splice(xml,patches);
}

type Edit={before:string;after:string};
type Selection={paragraph:string;start:number;cell?:number;cells?:number};
const visible=(n:Node):string=>n.name==="del"?"":n.name==="t"?n.text:n.children.map(visible).join("");
const tokens=(s:string)=>Array.from(new Intl.Segmenter(undefined,{granularity:"word"}).segment(s),x=>x.segment);

// Locate against the current reading, without changing pending deletions.
// A table anchor must agree with both the XML cell count and paragraph text.
function locate(nodes:Node[],before:string,anchor?:Selection){
 const cells=nodes.filter(n=>n.name==="tc");
 let paragraphs=nodes.filter(n=>n.name==="p");
 if(anchor?.cell!==undefined){
   if(cells.length!==anchor.cells||!cells[anchor.cell])throw Error("Table changed");
   paragraphs=paragraphs.filter(p=>p.parent===cells[anchor.cell!]);
 }
 const matches=paragraphs.map(n=>({n,value:visible(n)})).filter(({value})=>anchor?
   value===anchor.paragraph&&value.slice(anchor.start,anchor.start+before.length)===before:value.includes(before));
 if(matches.length!==1)throw Error("Ambiguous text");
 const {n,value}=matches[0],start=anchor?.start??value.indexOf(before);
 if(!anchor&&start!==value.lastIndexOf(before))throw Error("Ambiguous range");
 return {n,value,start};
}
function editText(xml:string,nodes:Node[],edits:Edit[],track:boolean,anchor?:Selection,base=false,idFloor=0){

 const patches:Patch[]=[];
 let id=nodes.reduce((max,n)=>Math.max(max,/^\d+$/.test(n.attrs.id)?Number(n.attrs.id):0),idFloor);
 const date=new Date().toISOString().slice(0,19)+"Z";
 const wrap=(tag:string,s:string)=>{
   if(++id>2147483647)throw Error("Revision IDs exhausted");
   return '<w:'+tag+' xmlns:w="'+W+'" w:id="'+id+'" w:author="Folio" w:date="'+date+'">'+s+'</w:'+tag+'>';
 };
 for(const edit of edits){
   let {before,after}=edit;
   const location=locate(nodes,before,anchor);
   const {n,value}=location;
   let start=location.start;
   if(!["body","tc"].includes(n.parent?.name||"")||n.opaque||
      /<w:(?:fldChar|instrText|moveFrom|moveTo|pPrChange|delInstrText|drawing|object|sdt|tab|br|cr)\b/.test(xml.slice(n.start,n.end)))throw Error("Complex paragraph");
   for(let parent=n.parent;parent;parent=parent.parent){
     if(!["tc","tr","tbl","body","document"].includes(parent.name))throw Error("Unsupported container");
     if(parent.children.some(c=>["tcPr","trPr"].includes(c.name)&&/<w:(?:ins|del|cellIns|cellDel|cellMerge)\b/.test(xml.slice(c.start,c.end))))throw Error("Structural revision");
   }
   // Keep unchanged prefixes and suffixes (including prior edits, bookmarks
   // and links) outside the splice. Retain a character to anchor insertions.
   const touched:{start:number;end:number}[]=[];
   if(track){
     const changes=diffArrays(tokens(before),tokens(after),{maxEditLength:3000});
     if(!changes?.length)throw Error("No change");
     let cursor=start;
     for(const h of changes){
       const next=cursor+(h.added?0:h.value.join("").length);
       if(h.added||h.removed)touched.push({start:cursor,end:next});
       cursor=next;
     }
     const context=(h:typeof changes[number])=>h.added||h.removed?0:h.value.join("").length;
     let left=context(changes[0]),right=context(changes.at(-1)!);
     if(left+right===before.length){
       if(left)left-=changes[0].value.at(-1)!.length;
       else right-=changes.at(-1)!.value[0].length;
     }
     start+=left;
     before=before.slice(left,before.length-right);
     after=after.slice(left,after.length-right);
   }
   const end=start+before.length;
   let offset=0;
   const all=n.children.map(r=>{
     const raw=visible(r),lo=offset;offset+=raw.length;
     return {r,lo,hi:offset,raw};
   });
   const spans=all.filter(s=>s.lo<end&&s.hi>start);
   if(!spans.length)throw Error("Missing range");
   const inserted=spans.filter(s=>s.r.name==="ins");
   if(inserted.length){
     if(!track||!base||edits.length!==1)throw Error("Pending insertion");
     // Never consume an unchanged revision between two separate edits.
     if(inserted.some(s=>!touched.some(t=>t.start<s.hi&&t.end>s.lo)))throw Error("Split the selection");
     const rows=history(xml,nodes);
     const choices=rows.map(row=>row.parts.some(part=>inserted.some(s=>s.r===part))?true:null);
     const current=resolve(xml,nodes,choices);
     return editText(current,parse(current),edits,true,anchor,false,id);
   }
   if(spans.some(({r})=>!plain(r,"t")||!xml.startsWith("<w:r",r.start)||
     /<w:rPrChange\b/.test(xml.slice(r.start,r.end))))throw Error("Unsafe range");
   // Preserve exact run properties. Unchanged graphemes keep their original run.
   // For a replacement, distribute its graphemes across the replaced runs.
   const segment=new Intl.Segmenter(undefined,{granularity:"grapheme"});
   const split=(s:string)=>Array.from(segment.segment(s),x=>x.segment);
   const boundaries=segment.segment(value);
   if(boundaries.containing(start)?.index!==start||(end<value.length&&boundaries.containing(end)?.index!==end))throw Error("Split grapheme");
   const original=split(before),updated=split(after),owners:number[]=[];
   let pos=start;
   for(const char of original){
     const owner=spans.findIndex(s=>s.lo<=pos&&pos+char.length<=s.hi);
     if(owner<0)throw Error("Split grapheme");
     owners.push(owner);pos+=char.length;
   }
   let at=0;

   const diff=diffArrays(original,updated,{maxEditLength:3000});
   if(!diff)throw Error("Edit too large");
   const insertionOwner=(i:number,k:number)=>{
     const count=diff[i-1]?.removed?diff[i-1].count:0;
     return owners[count?at-count+Math.floor(k*count/diff[i].count):Math.max(0,at-1)];
   };
   const output=spans.map(()=>"");
   const newOwners:number[]=[];
   for(let i=0;i<diff.length;i++){
     const h=diff[i];
     if(h.removed){at+=h.count;continue}

     h.value.forEach((ch,k)=>{
       const owner=h.added?insertionOwner(i,k):owners[at+k];
       output[owner]+=ch;
       newOwners.push(owner);
     });
     if(!h.added)at+=h.count;
   }
   const render=(i:number,s:string,tag="t")=>{
     if(!s)return "";
     const run=spans[i].r,pr=run.children.find(c=>c.name==="rPr");
     return xml.slice(run.start,run.inner)+(pr?xml.slice(pr.start,pr.end):"")+'<w:'+tag+' xml:space="preserve">'+escapeXml(s)+'</w:'+tag+'></w:r>';
   };
   if(!track){
     spans.forEach(({r,raw,lo},i)=>{
       const value=raw.slice(0,Math.max(0,start-lo))+output[i]+raw.slice(end-lo);
       if(value===raw)return;
       const ts=r.children.filter(c=>c.name==="t");
       if(ts.length===1&&ts[0].inner<ts[0].close&&(!/^\s|\s$/.test(value)||/xml:space="preserve"/.test(xml.slice(ts[0].start,ts[0].inner)))){
         patches.push({start:ts[0].inner,end:ts[0].close,value:escapeXml(value)});
       }else patches.push({start:r.start,end:r.end,value:render(i,value)});
     });
     continue;
   }
   // Leave shared context outside Word's revision marks. Group adjacent
   // deletion/insertion parts as a single review decision.
   const first=spans[0],last=spans.at(-1)!;
   const fragment=(chars:string[],indices:number[],tag="t")=>{
     let result="";
     for(let i=0;i<chars.length;){
       let j=i+1;
       while(j<chars.length&&indices[j]===indices[i])j++;
       result+=render(indices[i],chars.slice(i,j).join(""),tag);
       i=j;
     }
     return result;
   };
   let body=render(0,first.raw.slice(0,start-first.lo));
   // Word-level marking keeps changes readable (e.g. 周四上午 → 周三下午).
   // Style ownership still follows the finer grapheme alignment above.

   const changes=diffArrays(tokens(before),tokens(after),{maxEditLength:3000});
   if(!changes)throw Error("Edit too large");
   let oldPos=0,newPos=0;
   for(const h of changes){
     const chars=split(h.value.join(""));
     if(h.added)body+=wrap("ins",fragment(chars,newOwners.slice(newPos,newPos+chars.length)));
     else{
       const content=fragment(chars,owners.slice(oldPos,oldPos+chars.length),h.removed?"delText":"t");
       body+=h.removed?wrap("del",content):content;
     }
     if(!h.added)oldPos+=chars.length;
     if(!h.removed)newPos+=chars.length;
   }
   body+=render(spans.length-1,last.raw.slice(end-last.lo));
   patches.push({start:first.r.start,end:last.r.end,value:body});
 }
 return splice(xml,patches);
}
export async function nativeWord(bytes:Uint8Array,action?:{choices:(boolean|null)[]}|{edits:Edit[];track:boolean;anchor?:Selection;base?:boolean}){
 const entries=listZipEntries(bytes),part="word/document.xml",main=entries.find(e=>e.name===part);
 if(!main)throw Error("No Word body");
 const xml=utf8Text(await readZipEntryData(bytes,main)),nodes=parse(xml);
 if(!action)return history(xml,nodes).map(({parts,...row})=>row);
 const next="choices" in action?resolve(xml,nodes,action.choices):editText(xml,nodes,action.edits,action.track,action.anchor,action.base);
 parse(next);
 const files=[];
 for(const e of entries)files.push({name:e.name,data:e.name===part?utf8Bytes(next):await readZipEntryData(bytes,e)});
 return buildZip(files);
}
