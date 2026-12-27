import {readFileSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const read=file=>readFileSync(file,'utf8');
const pkg=JSON.parse(read('package.json'));
const lock=JSON.parse(read('package-lock.json'));
assert.equal(pkg.name,lock.name);
assert.equal(pkg.version,lock.version);
assert.equal(JSON.parse(read('paseo-plugin.json')).id,'paseo-folio');
for(const file of [...pkg.files,'LICENSE','README.md']) statSync(file);
for(const file of ['README.md','README.zh-CN.md','docs/architecture.md','docs/architecture.zh-CN.md','THIRD_PARTY_NOTICES.md']){
  for(const [,href] of read(file).matchAll(/\]\(([^)]+)\)/g)){
    if(!href.startsWith('https://')&&!href.startsWith('#'))statSync(resolve(file,'..',decodeURIComponent(href.split('#')[0])));
  }
}
for(const [file,platform] of [['index.client.tsx','browser'],['index.server.ts','node']]){
 const {metafile}=await build({entryPoints:[file],platform,format:'esm',bundle:true,packages:'external',write:false,metafile:true,logLevel:'error'});
 for(const f of Object.keys(metafile.inputs)){
  assert(pkg.files.some(item=>item.endsWith('/')?f.startsWith(item):f===item),'Missing runtime source: '+f);
 }
 console.log(file,Object.keys(metafile.inputs).length,'source files');
}
