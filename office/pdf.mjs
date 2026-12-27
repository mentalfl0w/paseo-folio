import {getDocument} from 'pdfjs-dist/build/pdf.mjs'
import {WorkerMessageHandler} from 'pdfjs-dist/build/pdf.worker.mjs'
globalThis.pdfjsWorker={WorkerMessageHandler}
const main=document.querySelector('main'),nav=document.querySelector('nav')
const button=(text,fn)=>{const b=document.createElement('button');b.textContent=text;b.onclick=fn;nav.append(b);return b}
async function load(){
 main.textContent='正在打开 PDF…'
 const data=Uint8Array.from(atob(document.body.dataset.file),c=>c.charCodeAt(0))
 const pdf=await getDocument({data,isEvalSupported:false,useSystemFonts:true,useWorkerFetch:false,maxImageSize:12000000}).promise
 let n=1
 const prev=button('上一页',()=>render(n-1)),label=document.createElement('strong')
 nav.append(label)
 const next=button('下一页',()=>render(n+1))
 async function render(i){
 prev.disabled=next.disabled=true
 try{
 const page=await pdf.getPage(i),unit=page.getViewport({scale:1})
 const view=page.getViewport({scale:Math.min(2,1900/Math.max(unit.width,unit.height))})
 const canvas=document.createElement('canvas')
 canvas.width=view.width;canvas.height=view.height;canvas.style='display:block;width:100%;max-width:920px;margin:14px auto'
 await page.render({viewport:view,canvasContext:canvas.getContext('2d')}).promise
 main.replaceChildren(canvas);page.cleanup();n=i;label.textContent=n+' / '+pdf.numPages
 }catch{main.textContent='无法显示此页'}finally{prev.disabled=n<=1;next.disabled=n>=pdf.numPages}
 }
 await render(1)
}
load().catch(()=>main.textContent='PDF 无法打开，请检查文件或加密状态。')
