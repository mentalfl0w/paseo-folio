const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {taskMessage}=load('client/task-message.ts'),{taskPrompt}=load('client/launch.ts');
const {palette,uiSize}=load('client/visual.ts');
for(const en of [false,true]){
 for(const excerpt of ["","Text"]){
 const text=taskPrompt("Check",[{path:"a.txt",location:"Line 1",excerpt}],"",en);
 const suffix=en?"Prefer built-in office tools. Keep originals.":"优先使用内置办公工具，保留原件。";
 assert.deepEqual(taskMessage(text+"\n"+suffix),{text:"Check",paths:["a.txt"]});
 assert.equal(taskMessage(text+"\ninvalid"),undefined);
 }
}
assert.equal(palette({surface0:"rgb(250, 250, 250)"}).light,true);
assert.equal(palette({surface0:"#121212"}).light,false);
assert(uiSize({fontSize:{base:18}},14)>uiSize({fontSize:{base:14}},14));
const lang=load("client/lang.ts");
lang.bindLanguage({i18n:{locale:"en"}});
assert.equal(lang.sampleLabel("正文 1 · 标题　正文 1 · 标题"),"Paragraph 1 · Heading　正文 1 · 标题");
const {previous,continuePrompt}=load("shared/continuation.ts");
const saved=[[1,"abc.docx"],[2,"a.txt"]];
assert.deepEqual(previous(continuePrompt("start",saved,true)),{original:"start",saved});
assert.deepEqual(previous(continuePrompt(continuePrompt("start",saved,true),saved)),{original:"start",saved});
