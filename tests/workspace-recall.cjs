const assert=require("node:assert/strict"),{buildSync}=require("esbuild");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {recall,registerRecall,around}=load("server/recall.ts");
const {recallKey,workspaceNote,contextText,noteKey}=load("shared/recall.ts");
const meta={},w={workspaceDirectory:"/demo",metadata:meta};
const a={id:"pi",provider:"pi",workspaceId:"work",cwd:"/demo"};
const row=(seq,type="user_message",text="Find me")=>({seqStart:seq,seqEnd:seq,item:{type,text},timestamp:"2026-12-27"});
let reads=0,hook;
const paseo={workspaces:{ref:()=>({refresh:async()=>w})},agents:{
 list:async()=>({entries:[a,{...a,background:true},{...a,cwd:"/another"},{...a,workspaceId:"foreign"},{...a,archivedAt:1},{...a,id:"current"}].map(agent=>({agent})),pageInfo:{hasMore:false}}),
 ref:id=>({timeline:{refetch:async({direction})=>{
  reads++;
  return {agentId:id,activeSegmentStartSeq:2,retirements:[{retireFromSeq:4,seq:5}],hasOlder:direction==="tail",startCursor:{seq:5},
   entries:direction==="tail"?[row(8,"assistant_message"),row(7,"tool_call"),row(6,"assistant_message","```ui\nFind me\n```")]:[row(4),row(3),row(1)]};
 }}})
}};
(async()=>{
 const r=await recall(paseo,"work","find","current");
 assert.equal(reads,2);assert.equal(r.checked,1);
 assert.deepEqual(r.hits.map(h=>h.seq),[8,3]);
 assert.equal(contextText("",undefined,true),"");
 assert.match(contextText(workspaceNote({[noteKey]:" Example "}),r.hits[0],true),/Example[\s\S]*> Find me/);
 assert.ok(around("a".repeat(2000)+"needle",2000,500).endsWith("needle"));
 registerRecall({handle(){},addHook(name,fn){hook=fn}});
 const request={workspaceId:"work",cwd:a.cwd,agentId:"current",tools:[],purpose:"interactive",capabilities:{tools:true,disabledTools:[]}};
 assert.equal(await hook({request},{paseo}),undefined);
 meta[recallKey]=true;
 const result=await hook({request},{paseo});
 assert.equal(await hook({request:result},{paseo}),undefined);
 const run=()=>result.tools[0].execute({query:"find"},{paseo,signal:new AbortController().signal,agent:{...a,id:"current"}});
 assert.equal(JSON.parse((await run()).text).hits.length,2);
 delete meta[recallKey];
 assert.ok((await run()).isError);
 assert.equal(reads,4);
})().catch(err=>{console.error(err);process.exitCode=1});
