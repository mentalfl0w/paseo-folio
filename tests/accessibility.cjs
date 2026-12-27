const {buildSync}=require("esbuild");
const assert=require("node:assert/strict");
const mod={exports:{}};
new Function("module",buildSync({entryPoints:["client/visual.ts"],bundle:true,write:false,format:"cjs"}).outputFiles[0].text)(mod);
const {uiSize,leading}=mod.exports;
assert.equal(uiSize({},14),14);
assert.equal(uiSize({},10),12);
assert.equal(uiSize({fontSize:{base:18,content:15}},14),18);
assert.equal(uiSize({fontSize:{base:14,content:20}},14),14);
const small={fontSize:{sm:10,base:12,lg:14,xl:16,content:18}};
assert.equal(uiSize(small,12),10);
assert.equal(uiSize(small,15),12);
assert.equal(uiSize(small,16),14);
assert.equal(leading(small,21),18);
for(const design of [12,13,14,15,16,17,24,27]){
 let previous=0;
 for(const base of [12,14,16,18,20,22,24]){
  const theme={fontSize:{base}};
  const size=uiSize(theme,design);
  assert(size>=previous&&size>=base-2);
  assert(leading(theme,design+6)>size);
  previous=size;
 }
}
console.log("PASS interface size, content independence, fallback and line height");
