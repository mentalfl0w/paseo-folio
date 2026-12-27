const assert=require('node:assert/strict')
const js=require("esbuild").buildSync({entryPoints:["client/outputs.ts"],write:false,bundle:true,format:"cjs"}).outputFiles[0].text
const mod={exports:{}};new Function("module",js)(mod)
const {outputs}=mod.exports
const row=(filePath,type="write",status="completed")=>({item:{type:"tool_call",status,detail:{type,filePath}}})
const check=(rows,expected=[])=>assert.deepEqual(outputs(rows,"/work"),expected)
check([row("/work/result.xlsx"),row("result.xlsx","edit")],["result.xlsx"])
check([row("old.pdf","write","failed"),row("new.pdf","write","running")])
check([row("/work2/no.pdf"),row("../no.csv"),row("a/%2e%2e/b.xlsx"),row("https://host/a.pdf")])
check([row("a.csv","read")])
check([{item:{type:"user_message"}},row("a.md")])
check([{item:{type:"provider_switch"}},row("a.md")])
assert.deepEqual(outputs([row("C:\\work\\材料.docx")],"C:\\work"),["材料.docx"])
console.log("7 groups passed")
