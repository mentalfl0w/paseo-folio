const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const src=buildSync({entryPoints:["client/browse-state.ts"],bundle:true,write:false,format:"cjs",platform:"node"}).outputFiles[0].text;
const m={exports:{}};
new Function("module",src)(m);
const {remember,returning,forget,location}=m.exports;
for(const path of ["目录/资料.md","A.MD","文档.Markdown"]){
 assert.deepEqual(location(path,"第 8 行"),{path});
 assert.deepEqual(location(path,"第 8 行",true),{path,lineStart:8});
 assert.deepEqual(location(path,"文件名",true),{path});
}
assert.deepEqual(location("notes.md.txt","第 3 行"),{path:"notes.md.txt",lineStart:3});
const r={page:7,host:"a",workspace:"foo",directory:"/foo",paths:["a.md"],query:"资料"};
remember(r);assert.equal(returning("b"),undefined);
forget("b");assert.equal(returning("a"),r);
forget("a");assert.equal(returning("a"),undefined);
const now=Date.now;
try{
 remember(r);Date.now=()=>now()+601000;
 assert.equal(returning("a"),undefined);
}finally{Date.now=now}
console.log("PASS preview routing, line navigation, host scoping, reset and expiry");
