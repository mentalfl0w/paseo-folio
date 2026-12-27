const assert=require("node:assert/strict"), fs=require("node:fs"),{buildSync}=require("esbuild");
function load(entry){
 const m={exports:{}};
 new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin"]}).outputFiles[0].text)(m,id=>id==="@getpaseo/plugin"?{defineRpc:x=>x}:require(id));
 return m.exports
}
const {getDefault,setDefault,validDefault,subscribeDefaults}=load("client/model-preference.ts");
const data=new Map();
global.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
const choice={provider:"local",model:"qwen"};
let touched=0;const off=subscribeDefaults(()=>touched++);
assert.equal(getDefault("host-a"),null);
assert.equal(setDefault("host-a",choice),true);
assert.deepEqual(getDefault("host-a"),choice);
assert.equal(getDefault("host-b"),null);
assert.equal(touched,1);off();
const catalog=[{provider:"local",enabled:true,status:"ready",models:[{id:"qwen"}]}];
assert.equal(validDefault(choice,catalog),true);
assert.equal(validDefault(choice,[{...catalog[0],enabled:false}]),false);
assert.equal(validDefault({...choice,model:"other"},catalog),false);
const reloaded=load("client/model-preference.ts");
assert.deepEqual(reloaded.getDefault("host-a"),choice);
setDefault("host-a",null);assert.equal(data.size,0);
const {classify,checkPrompt}=load("shared/model-check.ts");
for(const [s,want] of [["HTTP 401 Bearer token=secret","auth"],["429 rate limit","quota"],["ECONNREFUSED","network"],["spawn ENOENT","missing"],["model foo not found","model"],["timed out","timeout"]])assert.equal(classify(s),want);
const {verifyModel,registerModelCheck}=load("server/model-check.ts");
const initial={id:"test",choice,status:"running"};
async function run(response){
 let dir,archived=false,workspaceArchived=false;
 const paseo={
  providers:{waitForReady:async()=>({entries:catalog})},
  agents:{create:async o=>{
   dir=o.cwd;assert.ok(dir.includes("folio-model-check-"));assert.deepEqual(fs.readdirSync(dir),[]);
   assert.equal(o.background,true);assert.equal(o.prompt,checkPrompt);assert.deepEqual(o.config.toolPolicy,{preapproved:[],unmatched:"deny"});
   assert.equal(o.config.provider,"local/qwen");
   return {workspaceId:"w",waitForFinish:async()=>response,archive:async()=>{archived=true}};
  }},
  workspaces:{ref:()=>({refresh:async()=>({workspaceDirectory:dir,background:true})}),archive:async()=>{workspaceArchived=true;return {archivedAt:"now"}}}
 };
 const out=await verifyModel(paseo,initial);
 assert.ok(archived&&workspaceArchived&&!fs.existsSync(dir));assert.equal(out.cleanup,"done");
 return out;
}
(async()=>{
 assert.equal((await run({status:"idle",lastMessage:"FOLIO_OK"})).status,"ok");
 assert.equal((await run({status:"idle",lastMessage:"Different"})).status,"unexpected");
 assert.equal((await run({status:"error",error:"HTTP 401 secret-key"})).reason,"auth");
 assert.equal((await run({status:"permission"})).reason,"permission");
 assert.equal((await run({status:"timeout"})).reason,"timeout");
 let handlers={};registerModelCheck({handle:(rpc,fn)=>handlers[rpc.name]=fn});
 let release;const paseo={providers:{waitForReady:()=>new Promise(resolve=>release=resolve)}};
 let a=await handlers["folio.model.check.start"](choice,{paseo});
 let b=await handlers["folio.model.check.start"]({...choice,model:"other"},{paseo});
 assert.equal(a.id,b.id);release({entries:[]});
 await new Promise(r=>setImmediate(r));
 const f=await handlers["folio.model.check.state"](choice);assert.equal(f.result.reason,"missing");assert.equal(f.busy,false);
 console.log("model preference, isolation, response, diagnostics and concurrency passed");
})()
