const assert=require("node:assert/strict");
const m={exports:{}};
new Function("module","require",require("esbuild").buildSync({entryPoints:["client/connections.ts"],bundle:true,platform:"node",format:"cjs",write:false,external:["zod"]}).outputFiles[0].text)(m,require);
const {connections,reviewList,reviewKey}=m.exports;
const data={paths:["new/report.docx","a.txt","x.xlsx"],moves:{"old.docx":"new/report.docx","source.txt":"a.txt"}};
const rows=[
 {path:"old.docx",agent:"r",origin:"writes",source:{inputs:["source.txt","x.xlsx"]}},
 {path:"x.xlsx",agent:"s",origin:"writes",source:{inputs:["source.txt"]}},
 {path:"x.xlsx",agent:"l",origin:"links",source:{inputs:["old.docx"]}}
];
assert.deepEqual(connections("new/report.docx",rows,{},data),{agents:["r"],inputs:["a.txt","x.xlsx"],outputs:[]});
assert.deepEqual(connections("a.txt",rows,{},data),{agents:["r","s"],inputs:[],outputs:["new/report.docx","x.xlsx"]});
assert.deepEqual(connections("x.xlsx",rows,{},data),{agents:["r","s","l"],inputs:["a.txt"],outputs:["new/report.docx"]});
assert.deepEqual(reviewList({[reviewKey]:["a.txt","../outside.txt","a.txt",false]}),["a.txt"]);
console.log("PASS source and output links, moved endpoints, link-only exclusions and review queue");
