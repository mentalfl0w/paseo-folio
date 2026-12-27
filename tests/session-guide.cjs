const assert=require("node:assert/strict"),{buildSync}=require("esbuild");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {withGuide,sessionGuide}=load("server/session-guide.ts");
const base={workspaceId:"w",purpose:"interactive",metadata:{"folio.office":true,"folio.guide":1},capabilities:{appendSystemPrompt:true},appendSystemPrompt:["prior"]};
for(const route of ["builtin","external"]){
 const req={...base,metadata:{...base.metadata,"folio.route":route}};
 const applied=withGuide(req);
 assert.deepEqual(applied.appendSystemPrompt,["prior",sessionGuide(req)]);
 assert.match(sessionGuide(req),route==="external"?/第三方能力优先/:/办公工具可用时/);
 assert.match(sessionGuide(req),/folio-office/);
 assert.equal(withGuide(applied),undefined);
 assert.equal(withGuide({...req,capabilities:{appendSystemPrompt:false}}),undefined);
}
for(const patch of [{background:true},{purpose:"history"},{workspaceId:null},{metadata:{}},{metadata:{"folio.office":true,"folio.guide":0}}]){
 assert.equal(withGuide({...base,...patch}),undefined);
 assert.equal(sessionGuide({...base,...patch}),"");
}
console.log("Session guide scope, provider capability, preference and idempotency passed");
