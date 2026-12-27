import {build} from "esbuild";
import {writeFileSync} from "node:fs";
const out=await build({entryPoints:["office/word-editor/word.mjs"],bundle:true,platform:"browser",format:"esm",write:false,minify:true,external:["node:zlib"],loader:{".svg":"text",".css":"text"},define:{"process.env.NODE_ENV":'"production"'},legalComments:"inline"});
writeFileSync("client/word-renderer.ts","export const wordRenderer="+JSON.stringify(out.outputFiles[0].text.replace(/<\/script/gi,"<\\/script"))+";\n");
