import {connectNative} from "./native-frame.mjs";
import {wordRevisions} from "./word-revisions.mjs";
import {citations} from "./shared/citations";
function linkSources(send){
 const paths=JSON.parse(decodeURIComponent(paper.dataset.sources||"%5B%5D"));
 if(!paths.length)return;
 for(const p of paper.querySelectorAll("article p")){
  const text=p.textContent;
  let end=text.length;
  for(const {start,label} of citations(text,paths).reverse()){
   if(start+label.length>end)continue;
   const walker=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
   const range=new Range();
   let offset=0;
   for(let node;node=walker.nextNode();){
    const next=offset+node.length;
    if(offset<=start&&next>start)range.setStart(node,start-offset);
    if(next>=start+label.length){
     range.setEnd(node,start+label.length-offset);
     const a=document.createElement("button");
     a.className="folio-source";
     a.textContent=label;
     a.onclick=()=>{paper.querySelectorAll(".folio-source").forEach(b=>b.classList.toggle("selected",b===a));send({kind:"source",label})};
     range.deleteContents();range.insertNode(a);end=start;break;
    }
    offset=next;
   }
  }
 }
}
import {connectReview} from "./review-frame.mjs";
import { renderAsync } from "docx-preview";
const paper = document.querySelector("main");
const status = document.querySelector("aside");
let natural = 0;
function fit() {
  if (!natural || paper.dataset.mode === "read") return;
  paper.style.zoom = String(Math.min(1, (innerWidth - 24) / natural));
}
window.addEventListener("resize", fit);
async function show() {
  try {
    const bytes = Uint8Array.from(
      atob(document.querySelector("#data").textContent),
      (c) => c.charCodeAt(0),
    );
    await renderAsync(bytes, paper, undefined, {
      inWrapper: false,
      ignoreFonts: true,
      ignoreHeight: paper.dataset.mode === "read",
      renderAltChunks: false,
      renderChanges: true,
      useBase64URL: true,
    });
    const sheets = [...paper.querySelectorAll("section.docx")];
    if (!sheets.length) throw Error();
    natural = Math.max(...sheets.map((s) => s.offsetWidth));
    const headings = [...paper.querySelectorAll("article p")]
      .filter(
        (el) =>
          /docx_(title|heading[1-6])\b/i.test(el.className) &&
          el.textContent.trim(),
      )
      .slice(0, 200);
    const send = (message) => window.parent.postMessage(message, "*");
    send({
      kind: "outline",
      titles: headings.map((el) => el.textContent.trim().slice(0, 100)),
      count: paper.innerText.replace(/\s/g, "").length,
    });
    window.addEventListener("message", (event) => {
      if(event.source===parent&&event.data?.kind==="clear-source")
        paper.querySelectorAll(".folio-source.selected").forEach(b=>b.classList.remove("selected"));
      if (
        event.source === window.parent &&
        event.data?.kind === "jump" &&
        Number.isInteger(event.data.index)
      )
        headings[event.data.index]?.scrollIntoView({ block: "start" });
    });
    const capture = () => {
      const selection=window.getSelection();
      const text=selection?.toString().trim();
      let revision;
      if(text&&selection.rangeCount===1){
        const range=selection.getRangeAt(0).cloneRange();
        const node=range.startContainer;
        const p=(node.nodeType===1?node:node.parentElement)?.closest("article p");
        // Chromium triple-click often ends at offset zero in the next block.
        if(p&&!p.contains(range.endContainer)){
          const clipped=range.cloneRange();
          clipped.setEnd(p,p.childNodes.length);
          if(clipped.toString().trim()===text)range.setEnd(p,p.childNodes.length);
        }
        if(p&&p.contains(range.endContainer)){
          // A range beginning inside a deletion loses its wrapper when cloned.
          // Take two prefixes from the paragraph start so wrappers survive.
          const prefix=(node,offset)=>{
            const r=document.createRange();
            r.setStart(p,0);r.setEnd(node,offset);
            const fragment=r.cloneContents();
            fragment.querySelectorAll("del").forEach(d=>d.remove());
            return fragment.textContent;
          };
          const left=prefix(node,range.startOffset);
          const raw=prefix(range.endContainer,range.endOffset).slice(left.length);
          const paragraph=prefix(p,p.childNodes.length);
          const cell=p.closest("td,th"),cells=[...paper.querySelectorAll("article td,article th")];
          const start=left.length+raw.length-raw.trimStart().length;
          const anchor={paragraph,start,...cell?{cell:cells.indexOf(cell),cells:cells.length}:{}};
          revision={text:raw.trim(),anchor,pending:[...p.querySelectorAll("ins")].some(ins=>range.intersectsNode(ins))};
        }
      }
      if (text)
        send({
          kind: "quote",revision,
          text: text.slice(0, 4000),
          long: text.length > 4000,
        });
    };
    document.addEventListener("mouseup", capture);
    document.addEventListener("keyup", capture);
    document.addEventListener("touchend", () => setTimeout(capture, 200));
    connectNative(paper);
    connectReview(wordRevisions(paper));
    linkSources(send);
    status.remove();
    fit();
  } catch {
    paper.replaceChildren();
    status.textContent = "无法预览，请检查文件是否损坏或加密。";
  }
}
document.addEventListener("click", (e) => {
  if (e.target.closest("a")) e.preventDefault();
});
show();
