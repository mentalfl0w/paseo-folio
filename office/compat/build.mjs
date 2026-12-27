import {build} from 'esbuild';
import {writeFileSync} from 'node:fs';
const scripts={};
for(const id of ['sheet','doc','docx','ofd','slides']){
 const out=await build({entryPoints:['office/compat/'+id+'.mjs'],bundle:true,write:false,minify:true,platform:'browser',external:['canvas','linkedom','@xmldom/xmldom'],legalComments:'inline'});
 scripts[id]=out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
 console.log(id,scripts[id].length);
}
writeFileSync('client/preview-engines.ts','export const engines='+JSON.stringify(scripts));
