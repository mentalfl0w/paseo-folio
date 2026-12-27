import {build} from "esbuild";
import {writeFileSync} from "node:fs";
const out=await build({entryPoints:["office/editor/free-sheet.mjs"],bundle:true,write:false,minify:true,external:["node:zlib"],define:{"process.env.NODE_ENV":'"production"'},loader:{".css":"text"},legalComments:"inline"});
writeFileSync("client/free-sheet-renderer.ts","export const freeSheetRenderer="+JSON.stringify(out.outputFiles[0].text.replace(/<\/script/gi,"<\\/script"))+";\n");
