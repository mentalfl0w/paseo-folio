import {build} from "esbuild";
import {readFileSync,writeFileSync} from "node:fs";
const out=await build({entryPoints:["office/editor/sheet.mjs"],bundle:true,write:false,minify:true,define:{"process.env.NODE_ENV":'"production"'},loader:{".css":"text"},legalComments:"inline"});
const css=readFileSync("office/editor/node_modules/@fortune-sheet/react/dist/index.css","utf8");
writeFileSync("client/sheet-renderer.ts","export const sheetRenderer="+JSON.stringify(out.outputFiles[0].text.replace(/<\/script/gi,"<\\/script"))+";\nexport const sheetCSS="+JSON.stringify(css.replace(/<\/style/gi,"<\\/style"))+";\n");
