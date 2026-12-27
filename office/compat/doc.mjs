import {parseMsDocToHtml,mountMsDoc} from '@file-viewer/doc';
import {run,main} from './view.mjs';
run(async bytes=>{
 const result=await parseMsDocToHtml(bytes);
 mountMsDoc(main,result);
 if(!main.textContent.slice(result.css.length).trim()&&!main.querySelector('img,svg'))throw Error();
});
