import {build} from "esbuild";
import {writeFileSync} from "node:fs";
const out=await build({entryPoints:["office/execute.mjs"],bundle:true,platform:"node",format:"esm",minify:true,write:false,legalComments:"inline",banner:{js:'import {createRequire as folioCreateRequire} from "node:module";const require=folioCreateRequire(typeof __filename==="string"?__filename:(import.meta.url||process.cwd()+"/folio-engine.js"));'}});
writeFileSync("server/office-engine.js",out.outputFiles[0].text);
