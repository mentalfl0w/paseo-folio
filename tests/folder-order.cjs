const {buildSync}=require("esbuild"),assert=require("node:assert/strict");
const m={exports:{}};
new Function("module",buildSync({entryPoints:["client/folder-order.ts"],bundle:true,format:"cjs",write:false}).outputFiles[0].text)(m);
const {folderTitle,folderOrder}=m.exports;
const rows=[["4",null,"2026"],["2","2024",null],["1","2025",null],["3",null,"2027"]].map(([id,pinnedAt,lastPromptAt])=>({id,pinnedAt,lastPromptAt,name:"资料",title:null}));
assert.deepEqual(rows.sort(folderOrder).map(x=>x.id),["1","2","3","4"]);
assert.equal(folderTitle("  项目资料  "),"项目资料");
for(const x of [" ","\n","a\nb","a".repeat(81)])assert.equal(folderTitle(x),"");
console.log("PASS folder ordering, title validation");
