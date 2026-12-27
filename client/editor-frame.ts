import {tr} from "./lang";
import {sheetCSS} from "./sheet-renderer";
import {freeSheetRenderer} from "./free-sheet-renderer";
import {freePresentationRenderer} from "./free-presentation-renderer";
import {wordRenderer} from "./word-renderer";

// Scope document navigation to the free Word frame. Use the last valid
// editor selection, not the end of the visible canvas page.
const wordKeys=`<script>
window.addEventListener("keydown",event=>{
 if(event.key!=="End"||!(event.ctrlKey||event.metaKey)||event.shiftKey||event.altKey||event.isComposing)return;
 const node=document.querySelector("docen-document");
 if(!node||!event.composedPath().includes(node))return;
 if(event.composedPath().some(el=>el.matches?.("button,select,input:not([type=hidden]),[role=textbox]")&&el.getBoundingClientRect().width>8))return;
 const editor=node.getEditor?.(),state=editor?.state;
 const end=state?.selection?.constructor?.atEnd?.(state.doc);
 if(!end||!editor.view?.dispatch)return;
 event.preventDefault();event.stopImmediatePropagation();
 editor.view.dispatch(state.tr.setSelection(end).scrollIntoView());
},true);
</script>`;
export type Kind="word"|"sheet"|"presentation";
function b64(bytes:Uint8Array){let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw);}

// Both table and slide editors use this frame. Word requires its own module
// script and blob policy. File bytes and names are always base64 encoded.
export function htmlFor(kind:Kind,bytes:Uint8Array,file:{name:string},dark:boolean){
 if(kind==="word") return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; connect-src blob:; worker-src blob:; base-uri 'none'; form-action 'none'"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden;font:13px system-ui;background:#f5f6f6}docen-document{display:block;height:100%;width:100%}#status{position:absolute;top:12px;left:12px;right:12px;padding:10px;background:#fff;border:1px solid #d7dfdc;color:#29483e;z-index:10}#status[hidden]{display:none}</style><body data-file="${b64(bytes)}" data-name="${b64(new TextEncoder().encode(file.name))}" data-theme="${dark?"dark":"light"}" data-proposals="W10=" data-mode="free"><div id="root"></div><div id="status" role="status">${tr("正在载入 Word 编辑器…","Loading Word editor…")}</div>${wordKeys}<script type="module">${wordRenderer}</script></body>`;
 const sheet=kind==="sheet";
 return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; connect-src 'none'; worker-src blob:; base-uri 'none'; form-action 'none'">
<style>
${sheet?sheetCSS:""}
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#fff;color:#283744;font:13px system-ui}
body{display:flex;flex-direction:column}
#grid{position:relative;min-height:0;flex:1;width:100%}
</style><body data-file="${b64(bytes)}">
<div id="grid"></div>
<footer><span id="folio-position"></span><div id="status" role="status">${sheet?tr("正在检查工作簿…","Checking workbook…"):tr("正在检查演示文稿…","Checking presentation…")}</div></footer>
<script>${sheet?freeSheetRenderer:freePresentationRenderer}</script></body>`;
}
