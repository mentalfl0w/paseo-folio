import {renderAsync} from 'docx-preview';
import {run,main} from './view.mjs';
run(bytes=>renderAsync(bytes,main,undefined,{inWrapper:false,ignoreWidth:true,renderAltChunks:false}));
