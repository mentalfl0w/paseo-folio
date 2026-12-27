const {buildSync}=require("esbuild"),assert=require('node:assert/strict');
const m={exports:{}};
new Function('module',buildSync({entryPoints:['client/desk-layout.ts'],bundle:true,format:'cjs',write:false}).outputFiles[0].text)(m);
const {paneInfo,documents}=m.exports;
const panes=[{id:"a",kind:"main",activeTabId:"talk",tabIds:["talk"]},{id:"d",kind:"main",activeTabId:"1",tabIds:["1","2"]}];
const state={panes,tabs:[{id:"talk",panelId:"paseo/agent",params:{agentId:"g"},paneId:"a"},
 ...['input/a.docx','other\\a.docx'].map((path,i)=>({id:String(i+1),panelId:'paseo/file',params:{path},paneId:'d',modified:i===1})),
 {id:"external",panelId:"other/view",params:{path:"external.docx"},paneId:"hidden"}]};
assert.deepEqual(documents(state).map(x=>x.path),["input/a.docx","other/a.docx"]);
assert(paneInfo(state,"1").onlyFiles);
assert(paneInfo(state,"1").chat);
assert(!paneInfo(state,"2").onlyFiles);
state.panes[1].tabIds.push("external");
assert(!paneInfo(state,"1").onlyFiles);
state.panes.push({kind:"main",id:"third"});
assert(!paneInfo(state,"1").chat);
assert.equal(documents(state)[1].modified,true);
assert.equal(documents({panes:[],tabs:[]}).length,0);
console.log("PASS file switch, duplicate names, mixed tabs, unsaved state and three panes");
