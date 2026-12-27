// Only the Folio preview frame receives these events. Decisions stay in the host.
export function connectReview(resolve) {
  const send = data => parent.postMessage(data, "*");
  let generation = 0;
  const style = document.createElement("style");
  style.textContent = `
    [data-folio-item]{cursor:pointer;background-color:#fef1ce!important;outline:1px solid #d4b269;outline-offset:-1px}
    p[data-folio-item]{border-radius:4px;outline-offset:3px}
    [data-folio-item][data-decision="yes"]{background-color:#d8f2e5!important;outline-color:#8bc8a9}
    [data-folio-item][data-decision="no"]{background-color:#fbe8e1!important;outline-color:#d7a391}
    [data-folio-item][data-current]{outline:2px solid #19734f}
    [data-folio-item][data-decision="no"][data-current]{outline-color:#b35f46}
    .slide-scene [data-folio-item]{outline-offset:3px;border-radius:3px}
    .slide-thumb[data-folio-item]{outline-offset:-2px}
  `;
  document.head.append(style);
  document.addEventListener("click",e=>{
    const node=e.target.closest?.("[data-folio-item]");
    if(node)send({kind:"folio-select",index:Number(node.dataset.folioItem)});
  },true);
  window.addEventListener("message",async e=>{
    const m=e.data;
    if(e.source!==parent||m?.kind!=="folio-focus"||!Array.isArray(m.items)||!m.items[m.index])return;
    const id=++generation;
    document.querySelectorAll("[data-folio-item]").forEach(n=>{
      delete n.dataset.folioItem;delete n.dataset.current;delete n.dataset.decision;
    });
    let target;
    const mark=(node,i,primary=true)=>{
      if(!node||generation!==id)return;
      if(m.preview){if(i===m.index&&primary)target=node;return;}
      node.dataset.folioItem=String(i);
      node.dataset.decision=m.choices?.[i]==null?"pending":m.choices[i]?"yes":"no";
      if(i===m.index){node.dataset.current="";if(primary)target=node;}
    };
    try{await resolve(m.items,m.index,mark,m);}catch{}
    if(id!==generation)return;
    target?.scrollIntoView({block:"center",inline:"nearest"});
    send({kind:"folio-position",index:m.index,found:!!target});
  });
  send({kind:"folio-ready"});
}
