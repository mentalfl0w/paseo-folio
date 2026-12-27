const {buildSync}=require("esbuild"),assert=require("node:assert/strict");
function load(entry){
 const m={exports:{}};
 new Function("module",buildSync({entryPoints:["client/"+entry+".ts"],bundle:true,platform:"node",format:"cjs",write:false}).outputFiles[0].text)(m);
 return m.exports;
}
const {templateText,templates,choices,commandDraft,appendDraft}=load("commands");
const {expand}=load("expand");
const {readableAnswer}=load("message-text");
const {documentTarget,readerId}=load("reader-target");
assert.equal(documentTarget("资料/一.docx").panelId,readerId);
for(const p of ["报告.pdf","../一.docx","C:/材料.docx","https://site/一.docx","一.pptx"])assert.equal(documentTarget(p).panelId,"paseo/file");
assert.equal(new Set(templates.map(x=>x.name)).size,4);
assert.match(templateText(templates[3],'"访谈 1" 画展 1984'),/《访谈 1》和《画展 1984》/);
assert.equal(expand("a","$ARGUMENTS","$& $1 $$"),"$& $1 $$");
assert.throws(()=>expand("a","!"+String.fromCharCode(96)+"cmd"+String.fromCharCode(96),""));
assert.throws(()=>expand("a","$1 $1","问".repeat(8000)));
assert.equal(appendDraft("已有草稿  ","核实"),"已有草稿  \n\n核实");
assert.equal(commandDraft("核对","材料","原文"),"/核对 材料\n\n原文");
const rows=choices([{name:"a",kind:"command"},{name:"/a",kind:"skill"},{name:"a",kind:"command"},{name:"bad\nname"},{name:"b"}]);
assert.equal(rows.length,3);assert.equal(rows[0].kind,"skill");assert.equal(rows.find(t=>t.name==="b").kind,undefined);
const ui=String.fromCharCode(96).repeat(3);
assert.equal(readableAnswer("\u001b[32m第一段\u001b[0m\n"+ui+"ui\nCard()\n"+ui),"第一段");
assert.equal(readableAnswer(ui+"js\nprint()\n"+ui),ui+"js\nprint()\n"+ui);
assert.equal(readableAnswer(ui+"ui\npartial"),ui+"ui\npartial");
console.log("PASS templates, reader targets, names, quoted text");
for(const path of ["notes.md","会议记录.txt","schedule.csv"])assert.equal(documentTarget(path).panelId,readerId);
for(const path of ["../notes.md","/tmp/file.txt","C:/notes.md","../.hidden.csv"])assert.equal(documentTarget(path).panelId,"paseo/file");
