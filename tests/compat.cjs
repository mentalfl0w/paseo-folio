const {buildSync}=require("esbuild"),assert=require("node:assert/strict"),fs=require("node:fs");
const m={exports:{}};
new Function("module","require",buildSync({entryPoints:["shared/preview.ts"],bundle:true,platform:"node",format:"cjs",write:false}).outputFiles[0].text)(m,require);
const {panels,adapter}=m.exports;
const all=Object.values(panels).flat();
assert.equal(new Set(all).size,all.length);
const ole=Buffer.from('d0cf11e0a1b11ae1','hex'),zip=Buffer.from('504b0304','hex');
for(const [ext,engine] of Object.entries({et:'sheet',xls:'sheet',dps:'slides',ppt:'slides',wps:'doc',doc:'doc'})){
 assert.equal(adapter(ext.toUpperCase(),ole),engine);
 assert.equal(adapter(ext,zip),engine==='doc'?'docx':engine);
 assert.throws(()=>adapter(ext,Buffer.from('plain text')));
}
assert.equal(adapter('ofd',zip),'ofd');
assert.throws(()=>adapter('ofd',ole));
assert.throws(()=>adapter('jpg',zip));
assert.throws(()=>adapter('wps',Buffer.concat([ole,Buffer.alloc(8388608)])));
assert(!fs.readFileSync('index.server.ts','utf8').includes('previewRpc'));
console.log('PASS unique registration, type guards, size limits, local preview');
