// Only the document's own revision elements are annotated, never the host.
export function connectNative(paper){
 let selected=[];
 const style=document.createElement("style");
 style.textContent=`
   main article [data-revision]{cursor:pointer;text-underline-offset:3px}
   main article del[data-revision]{color:#992e38;background:#fee5e5}
   main article ins[data-revision]{color:#075b41;background:#ddf4e8}
   main[data-mode="read"][data-night] article del[data-revision]{color:#ffbec4;background:#532e38}
   main[data-mode="read"][data-night] article ins[data-revision]{color:#a1efd0;background:#154738}
   main article [data-revision][data-active]{outline:2px solid #359b82;outline-offset:2px}
   main article del[data-revision][data-kept="false"],main article ins[data-revision][data-kept="false"]{display:none}
   main article [data-revision][data-kept="true"]{text-decoration:none;color:inherit;background:none}
   main[data-mode=read][data-native] article p:not([class*=heading]):not([class*=title]) span{font-size:max(1em,var(--native-text))!important}
   main article p[data-reading]{outline:2px solid #359b82;outline-offset:4px}
 `;
 document.head.append(style);
 paper.addEventListener("click",e=>{
   const n=e.target.closest?.("[data-revision]");
   if(n)parent.postMessage({kind:"native-select",index:Number(n.dataset.revision)},"*");
 });
 window.addEventListener("message",e=>{
   const m=e.data;
   if(e.source!==parent||m?.kind!=="folio-native"||!Array.isArray(m.rows))return;
   paper.dataset.native="";
   paper.toggleAttribute("data-night",!!m.dark);
   paper.style.setProperty("--native-text",Math.min(40,Math.max(12,Number(m.size)||15))+"px");
   selected.forEach(n=>n.removeAttribute("data-reading"));
   selected=[];
   if(m.selection){
     const matches=[...paper.querySelectorAll("article p")].filter(p=>p.textContent.includes(m.selection));
     if(matches.length===1){selected=matches;matches[0].dataset.reading="";matches[0].scrollIntoView({block:"center"})}
     return;
   }
   const nodes=[...paper.querySelectorAll("article ins,article del")];
   let pos=0,active;
   const matches=[];
   for(const [index,row] of m.rows.entries()){
     for(const tag of row.kind==="replace"?["del","ins"]:[row.kind]){
       if(tag!=="ins"&&tag!=="del")continue;
       const n=nodes[pos++],value=tag==="ins"?row.after:row.before;
       if(!value){pos--;continue}
       if(!n||n.localName!==tag||n.textContent!==value)return;
       matches.push({n,index,tag});
     }
   }
   if(pos!==nodes.length)return;
   for(const {n,index,tag} of matches){
     n.dataset.revision=String(index);
     n.toggleAttribute("data-active",index===m.index);
     if(m.choices[index]==null)delete n.dataset.kept;
     else n.dataset.kept=String(m.choices[index]===(tag==="ins"));
     if(index===m.index)active=n.closest("p")||n;
   }
   active?.scrollIntoView({block:"center"});
 });
}
