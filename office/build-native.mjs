import {build} from "esbuild";
await build({entryPoints:["office/src/native-word.ts"],bundle:true,platform:"node",format:"esm",minify:true,legalComments:"inline",outfile:"server/native-engine.js"});
// Escape literal tabs in the generated XML character tables.
import {readFile,writeFile} from "node:fs/promises";
const file="server/native-engine.js";
await writeFile(file,(await readFile(file,"utf8")).replaceAll("\t","\\t"));
