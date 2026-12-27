export const main=document.querySelector('main'),nav=document.querySelector('nav');
export function add(root,tag,text){
 const el=document.createElement(tag);
 if(text!==undefined)el.textContent=text;
 root.append(el);
 return el;
}
export function fail(){
 nav.replaceChildren();
 main.replaceChildren();
 const box=add(main,'section');box.className='empty';
 add(box,'h3','暂时无法预览');
 add(box,'p','如果文件已加密或使用特殊格式，请在原应用中打开，另存为普通文档或 PDF。');
 document.body.dataset.status='failed';
}
export function run(fn){
 const bytes=Uint8Array.from(atob(document.body.dataset.file),c=>c.charCodeAt(0));
 delete document.body.dataset.file;
 Promise.resolve().then(()=>fn(bytes)).then(()=>{
  document.body.dataset.status='ready';
 }).catch(fail);
}
export async function pages(count,render){
 if(!count||count>1000)throw Error();
 let index=0;
 const prev=add(nav,'button','上一页'),counter=add(nav,'span'),next=add(nav,'button','下一页');
 async function show(i){
  index=i;prev.disabled=next.disabled=true;
  main.replaceChildren();
  await render(i);
  counter.textContent=(i+1)+' / '+count;
  nav.dataset.index=String(i);
  prev.disabled=!i;next.disabled=i>=count-1;
  window.scrollTo(0,0);window.dispatchEvent(new Event('folio-page'));
 }
 prev.onclick=()=>show(index-1).catch(fail);next.onclick=()=>show(index+1).catch(fail);
 window.addEventListener('folio-resume',e=>{if(e.detail>0&&e.detail<count)show(e.detail).catch(fail)},{once:true});
 await show(0);
}
