const assert=require("node:assert/strict")
const mod={exports:{}}
new Function("module",require('esbuild').buildSync({entryPoints:['client/provenance.ts'],write:false,bundle:true,format:'cjs'}).outputFiles[0].text)(mod)
const {parseSource,provenance}=mod.exports
const inputs=['报告.md','明细.csv']
const s=provenance('请继续修改工作区文件 "报告.md"，保留原件并另存为新文件。修改要求：精简',inputs,10)
assert.equal(s.parent,inputs[0])
assert.equal(provenance('请继续修改工作区文件 "报告.md"，保留该副本并另存为新文件。修改要求：精简',inputs,10).parent,inputs[0])
assert.equal(provenance('读 "报告.md"',inputs,8).parent,null)
assert.equal(parseSource(s,'报告.md').parent,null)
assert.deepEqual(parseSource({...s,inputs:[...inputs,'../外部.txt','明细.csv']},'新稿.md').inputs,inputs)
assert.equal(parseSource({...s,turn:-1},'新稿.md'),null)
console.log("provenance passed")
