import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'
const out=await build({entryPoints:['office/pdf.mjs'],bundle:true,write:false,minify:true})
writeFileSync('client/pdf-renderer.ts','export const pdfRenderer='+JSON.stringify(out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')))
