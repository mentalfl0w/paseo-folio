import {renderFileViewerOfd} from '@file-viewer/renderer-ofd';
import {run,main,add} from './view.mjs';
run(async bytes=>{
 const host=add(main,'div');
 host.style.height='100vh';
 const view=await renderFileViewerOfd(bytes.buffer,host,'ofd',{locale:'zh-CN'});
 window.addEventListener('pagehide',()=>view?.unmount(),{once:true});
});
