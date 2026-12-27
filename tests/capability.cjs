const assert=require("node:assert/strict"),{buildSync}=require("esbuild");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
(async()=>{
 const {sanitizeInventory}=load("server/plugin-inventory.ts");
 const raw=[{id:"example",name:"Example",enabled:true,status:"running",path:"/private/path",error:"SECRET",remote:"secret",env:{API_KEY:"SECRET"}},{id:"disabled",enabled:false,status:"disabled"},{id:"bad",enabled:true,status:"unknown"}];
 const cleaned=sanitizeInventory(raw);assert.equal(cleaned.plugins.length,2);assert.equal(cleaned.partial,true);assert(!JSON.stringify(cleaned).includes("SECRET"));assert(!JSON.stringify(cleaned).includes("/private/path"));
 const {capabilityObserver}=load("server/capability.ts");
 let hooks=[],read;
 const server={addHook:(_,fn)=>{hooks.push(fn);return()=>{}},handle:(_,fn)=>read=fn};
 const obs=capabilityObserver(server);obs.finish();
 const req={agentId:"a",workspaceId:"w",cwd:"/work",provider:"test",reason:"create",background:false,purpose:"interactive",metadata:{"folio.office":true,"folio.route":"external"},capabilities:{tools:true,mcpServers:true,disabledTools:["folio_office"]},tools:[{name:"outside"},{name:"folio_search"}],mcpServers:{third:{url:"secret",headers:{Authorization:"SECRET"}}}};
 await hooks[0]({request:req});await hooks[1]({request:{...req,tools:[...req.tools,{name:"folio_read"}]}});
 const paseo={agents:{ref:()=>({refresh:async()=>({agent:{background:false,workspaceId:"w",cwd:"/work",provider:"test"}})})},workspaces:{ref:()=>({refresh:async()=>({workspaceDirectory:"/work"})})}};
 const {snapshot}=await read({workspace:"w",agent:"a"},{paseo});
 assert.equal(snapshot.route,"external");assert.deepEqual(snapshot.registered,["folio_read"]);assert.deepEqual(snapshot.occupied,["folio_search"]);assert.deepEqual(snapshot.blocked,["folio_office"]);assert.deepEqual(snapshot.otherTools,["outside"]);assert.deepEqual(snapshot.mcpServers,["third"]);assert(!JSON.stringify(snapshot).includes("SECRET"));assert.equal((await read({workspace:"other",agent:"a"},{paseo})).snapshot,null);
 // No third-party capability available: preference remains external and
 // the observer reports only actual Folio registrations. No invented external.
 const fallback={...req,capabilities:{tools:true,mcpServers:true,disabledTools:[]},tools:[],mcpServers:{}};
 await hooks[0]({request:fallback});await hooks[1]({request:{...fallback,tools:[{name:"folio_search"},{name:"folio_read"},{name:"folio_office"}]}});
 const absent=(await read({workspace:"w",agent:"a"},{paseo})).snapshot;
 assert.equal(absent.route,"external");assert.deepEqual(absent.otherTools,[]);assert.deepEqual(absent.mcpServers,[]);assert.deepEqual(new Set(absent.registered),new Set(["folio_search","folio_read","folio_office"]));
 // New process must never claim old runtime observations.
 let freshRead;const fresh=capabilityObserver({addHook:()=>()=>{},handle:(_,fn)=>freshRead=fn});
 assert.equal((await freshRead({workspace:"w",agent:"a"},{paseo})).snapshot,null);fresh.close();
 const instructions=load("shared/office-instruction.ts"),work=load("shared/work-instruction.ts");
 assert.match(work.externalInstruction,/没有合适或可用的外部能力，再使用/);assert.match(instructions.externalOfficeInstruction,/若不可用，再使用 folio_office/);
 assert.equal(instructions.officeRequestText("任务\n\n"+work.externalInstruction+"\n\n"+instructions.externalOfficeInstruction),"任务");
 obs.close();assert.equal((await read({workspace:"w",agent:"a"},{paseo})).snapshot,null);
 console.log("Plugin inventory sanitization, capability observation, same-name, cross-workspace and routing passed");
})()
