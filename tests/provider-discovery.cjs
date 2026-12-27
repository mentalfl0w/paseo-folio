const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {discover,choicesFor,startupAdvice}=load("client/discovery.ts");
const routed=choicesFor([{provider:"omp",status:"ready",models:[
 {id:"openai-codex/gpt",metadata:{provider:"openai-codex"},label:"GPT"},
 {id:"openai/gpt",label:"GPT"},
 {id:"gateway/gpt",metadata:{provider:"team"},label:"GPT"},
]}]);
assert.deepEqual(routed.map(m=>[m.name,m.model]),[
 ["openai-codex · GPT","openai-codex/gpt"],
 ["openai · GPT","openai/gpt"],
 ["team · GPT","gateway/gpt"],
]);
assert.equal(choicesFor([{provider:"custom",status:"ready",models:[{id:"org/model",label:"Model"}]}])[0].name,"Model");
const {sessionGuide}=load("server/session-guide.ts");
const storage=new Map();
global.sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
const drafts=load("client/drafts.ts");
const key=drafts.draftId("host","folder");
drafts.saveDraft(key,"keep");
const resumed=load("client/drafts.ts");
assert.equal(resumed.readDraft(key),"keep");
assert.equal(resumed.readDraft(drafts.draftId("other","folder")),"");
resumed.sentDraft(key,"old");
assert.equal(resumed.readDraft(key),"keep");
resumed.sentDraft(key,"keep");
assert.equal(load("client/drafts.ts").readDraft(key),"");
const base={workspaceId:"w",purpose:"interactive",metadata:{"folio.office":true,"folio.guide":1},capabilities:{tools:true}};
assert.match(sessionGuide(base,["folio_read"]),/folio_read/);
assert.doesNotMatch(sessionGuide(base,["folio_read"]),/folio_office|folio_search/);
assert.doesNotMatch(sessionGuide({...base,capabilities:{tools:false}},["folio_read"]),/folio_read/);
assert.equal(sessionGuide({...base,background:true},[]),"");
assert(!startupAdvice("RPC process exited: personal text").includes("personal text"));
(async()=>{
 let n=0;
 const directory={waitForReady:async()=>{if(++n===1)throw Error("cold");return {entries:[{provider:"p",status:"ready",models:[{id:"local/a"},{id:"local/a"},{id:"b",isSelectable:false}]},{provider:"z",status:"ready",enabled:false,models:[{id:"c"}]}]}}};
 const choices=choicesFor(await discover(directory,()=>true));
 assert.equal(n,2);assert.equal(choices.length,1);assert.equal(choices[0].model,"local/a");
 n=0;await assert.rejects(discover(directory,()=>false));assert.equal(n,1);
})().catch(e=>{console.error(e);process.exitCode=1});
assert.doesNotMatch(sessionGuide(base,["folio_read","folio_office","folio_search"]),/报告.docx|"kind":/);
