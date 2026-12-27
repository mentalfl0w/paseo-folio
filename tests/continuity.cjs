const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {progressStore,progressKey}=load("client/review-progress.ts");
const {target,replaceFragment}=load("shared/rewrite.ts");
const data=new Map();
global.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
const a={path:"a.docx",sha256:"a".repeat(64)},b={path:"b.docx",sha256:"b".repeat(64)};
const key=progressKey("host","ws",a,b);
const one=progressStore(key,2),two=progressStore(key,2);
const state={position:1,name:"合并.docx",choices:[true,null],rewrites:{1:"新写法"}};
assert.equal(one.load(),null);one.store(state);
assert.deepEqual(two.load(),state);
for(const other of [progressKey("host2","ws",a,b),progressKey("host","ws2",a,b),progressKey("host","ws",a,{...b,sha256:"c".repeat(64)})]){
 assert.equal(progressStore(other,2).load(),null)
}
assert.throws(()=>progressStore(key,1).load());
one.store({...state,choices:[true,false]});
assert.throws(()=>two.store(state));assert.throws(()=>two.store(null));
one.store(null);assert.equal(data.size,0);
data.set(key,"{");assert.throws(()=>one.load());
const pair=(x,y)=>({before:{location:"幻灯片 1",text:x},after:{location:"幻灯片 1",text:y}});
const slide=pair("标题\n原文\n签字","标题\n建议\n签字");
assert.equal(target("x.pptx",slide).suggestion,"建议");
assert.equal(replaceFragment("x.pptx",slide,"修订").after.text,"标题\n修订\n签字");
assert.throws(()=>replaceFragment("x.pptx",slide,"多\n行"));
assert.equal(target("x.xlsx",pair("16","18")),undefined);
assert.throws(()=>replaceFragment("x.xlsx",pair("待定","安排"),"=SUM(A1)"));
console.log("PASS review recovery, version scope, conflicts, corrupt records, single-line changes and numeric guards");
