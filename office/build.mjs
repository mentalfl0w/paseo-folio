import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'
const out=await build({entryPoints:['office/run.mjs'],bundle:true,write:false,minify:true})
writeFileSync('client/office-renderer.ts','export const officeRenderer='+JSON.stringify(out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')))
