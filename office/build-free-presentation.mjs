import {build} from "esbuild";
import {writeFileSync} from "node:fs";
const out=await build({entryPoints:["office/ppt-editor/presentation.mjs"],bundle:true,write:false,minify:true,legalComments:"inline",external:["node:zlib"]});
writeFileSync("client/free-presentation-renderer.ts","export const freePresentationRenderer="+JSON.stringify(out.outputFiles[0].text.replace(/<\/script/gi,"<\\/script"))+";\n");
