// Annotate the disposable DOCX frame only. The merge service owns file writes.
export function wordRevisions(paper) {
  let restore = [];
  const style = document.createElement("style");
  style.textContent = `
    main article p[data-folio-item] {outline:0;background:transparent!important;cursor:pointer;position:relative}
    main article p[data-folio-item]::after {content:"";position:absolute;left:-12px;top:0;bottom:0;width:2px;background:#8e9da5}
    main article p[data-folio-item][data-current]::after {background:#269475;width:4px}
    main article p[data-folio-item]:focus-visible {outline:2px solid #269475}
    main article p[data-folio-item] del[data-edit] {color:#9e3434;background:#ffeded;text-decoration:line-through;margin-inline-end:0.2em}
    main article p[data-folio-item] ins[data-edit] {color:#056447;background:#d8f5e8;text-decoration:underline;text-underline-offset:3px}
    main[data-mode="read"][data-review="dark"] article p[data-folio-item][data-decision="pending"] del[data-edit] {background:#522e34;color:#ffb7bb}
    main[data-mode="read"][data-review="dark"] article p[data-folio-item][data-decision="pending"] ins[data-edit] {background:#154738;color:#a5f2d2}
    main article p[data-folio-item][data-decision="no"] ins[data-edit],
    main article p[data-folio-item][data-decision="yes"] del[data-edit] {display:none}
    main article p[data-folio-item][data-decision="no"] del[data-edit],
    main article p[data-folio-item][data-decision="yes"] ins[data-edit] {color:inherit;background:transparent;text-decoration:none;margin-inline-end:0}
    main article p[data-folio-item][data-decision]:not([data-decision="pending"]) {min-height:1em}
    main[data-mode="read"][data-review] article p:not([class*=heading]):not([class*=title]) :is(span,ins,del) {font-size:max(1em,var(--review-text))!important}
  `;
  document.head.append(style);
  paper.addEventListener("keydown",event=>{
    if(event.target.dataset.folioItem!==undefined&&(event.key==="Enter"||event.key===" ")){
      event.preventDefault();event.target.click();
    }
  });
  return (items,index,mark,message)=>{
    for(const reset of restore)reset();
    restore=[];
    const rows=[...paper.querySelectorAll("article p")].filter(n=>n.textContent.trim());
    const number=block=>Number(/^正文 (\d+)/.exec(block?.location)?.[1])-1;
    const exact=(row,block)=>row&&row.textContent.trim()===block?.text;
    paper.dataset.review=message.dark?"dark":"light";
    paper.style.setProperty("--review-text",Math.min(40,Math.max(12,Number(message.size)||15))+"px");
    let offset=0;
    items.forEach(({before,after},i)=>{
      let row=rows[number(after)];
      if(message.preview){
        if(!exact(row,after)){
          const hits=rows.filter(r=>exact(r,after));
          row=hits.length===1?hits[0]:null;
        }
        if(row)mark(row,i);
        return;
      }
      const slot=number(before)+offset;
      offset+=Number(!before)-Number(!after);
      if(!after){
        // A deletion has no proposal node. Require a verified neighbor.
        const next=rows[slot],prev=rows[slot-1],ctx=items[i].context;
        if(!ctx||!(next&&ctx.trailing.startsWith(next.textContent.trim().slice(0,80))||
                    prev&&ctx.leading.endsWith(prev.textContent.trim().slice(-80))))return;
        row=document.createElement("p");
        if(next)next.before(row);else prev.after(row);
        restore.push(()=>row.remove());
      }else if(!exact(row,after))return;
      const original=before?.text||"",suggestion=message.rewrites?.[i]??after?.text??"";
      if(!annotate(row,original,suggestion,after?.text||"",restore))return;
      row.tabIndex=0;
      restore.push(()=>row.removeAttribute("tabindex"));
      mark(row,i);
    });
  };
}

// Split text nodes, keeping all surrounding runs, links and paragraph styles.
function annotate(row,old,next,proposal,restore){
  // Include complete words in both marks (e.g. 周四上午 → 周三下午).
  const segmenter=typeof Intl.Segmenter==="function"?new Intl.Segmenter(undefined,{granularity:"word"}):null;
  const split=value=>segmenter?Array.from(segmenter.segment(value),part=>part.segment):Array.from(value);
  const a=split(old),b=split(next);
  let start=0,end=0;
  while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++;
  while(end<Math.min(a.length,b.length)-start&&a[a.length-end-1]===b[b.length-end-1])end++;
  const leading=b.slice(0,start).join(""),trailing=b.slice(b.length-end).join("");
  const removed=a.slice(start,a.length-end).join(""),added=b.slice(start,b.length-end).join("");
  const make=(tag,text)=>{
    const el=document.createElement(tag);
    el.dataset.edit="";el.textContent=text;return el;
  };
  if(!proposal){row.append(make("del",removed));return true}
  if(proposal!==next){
    const children=[...row.childNodes];
    row.replaceChildren(leading,make("del",removed),make("ins",added),trailing);
    restore.push(()=>row.replaceChildren(...children));return true;
  }
  const walker=document.createTreeWalker(row,NodeFilter.SHOW_TEXT),nodes=[];
  for(let n;n=walker.nextNode();)nodes.push(n);
  const from=row.textContent.length-row.textContent.trimStart().length+leading.length,to=from+added.length;
  let position=0,started=false;
  for(const node of nodes){
    const left=position,text=node.data;
    position+=text.length;
    if(position<from||left>to||started&&left>=to)continue;
    const lo=Math.max(0,from-left),hi=Math.min(text.length,to-left);
    const pieces=[document.createTextNode(text.slice(0,lo))];
    if(!started&&removed)pieces.push(make("del",removed));
    if(hi>lo)pieces.push(make("ins",text.slice(lo,hi)));
    pieces.push(document.createTextNode(text.slice(hi)));
    node.replaceWith(...pieces);
    restore.push(()=>{pieces[0].replaceWith(node);pieces.slice(1).forEach(p=>p.remove())});
    started=true;
  }
  return started;
}
