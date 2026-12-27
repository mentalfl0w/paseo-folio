const assert=require("node:assert/strict"),{buildSync}=require("esbuild");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {toolState}=load("shared/tool-state.ts");
const s={route:"builtin",toolTransport:true,registered:["folio_read"],blocked:[],occupied:[]};
const work={turn:20,steps:[{kind:"read",state:"done"},{kind:"read",state:"failed"},{kind:"write",state:"done"}]};
const status=(patch={},seg=10)=>toolState({...s,...patch},"folio_read",work,seg);
assert.equal(status().latest,"failed");
assert.equal(status({},21).latest,undefined);
for(const [key,expected] of [[{route:"off"},"off"],[{blocked:s.registered},"blocked"],[{occupied:s.registered},"occupied"],[{registered:[]},"missing"],[{toolTransport:false},"unsupported"]]){
 assert.deepEqual(status(key),{availability:expected,latest:undefined});
}
work.steps.push({kind:"read",state:"running"});
assert.equal(status().latest,"running");
