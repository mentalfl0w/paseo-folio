const assert=require("node:assert/strict"),{buildSync}=require("esbuild");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin"]}).outputFiles[0].text)(m,id=>id==="@getpaseo/plugin"?{}:require(id));return m.exports}
const {Checkpoints,checkpointKey}=load("client/editor-session.ts");
const {collectManualCopy}=load("server/manual-copy.ts"),{manualRecords,manualCopyKey}=load("shared/manual-copy.ts");
(async()=>{
 const c=new Checkpoints(2,8),a=checkpointKey("h","w","x"),b=checkpointKey("h","w2","x"),d=checkpointKey("h2","w","x");
 const item={sha256:"0".repeat(64),data:"AAAA",name:"copy.docx"};
 assert(c.put(a,item));assert(c.put(b,item));assert(!c.put(d,item));assert(!c.put(a,{...item,data:"AAAAAAAA"}));assert.deepEqual(c.get(a),item);
 c.remove(b);assert(c.put(d,item));assert.equal(c.get(b),undefined);
 const result={path:"copy.docx",sha256:"a".repeat(64),size:100},input={source:"original.docx",sha256:"b".repeat(64)};
 let meta={};assert.deepEqual(await collectManualCopy(result,input,"review",async v=>{meta=v}),{...result,collected:true});
 const r=manualRecords(meta)[0];assert.equal(r.source,input.source);assert.equal(r.sourceSha256,input.sha256);assert.equal(r.field,manualCopyKey(result.path));assert.equal(r.mode,"review");
 assert.equal(manualRecords({"folio.copy.wrong":meta[r.field]}).length,0);
 assert.equal(manualRecords({[r.field]:{...meta[r.field],source:"../wrong.docx"}}).length,0);
 assert.deepEqual(await collectManualCopy(result,input,"free",async()=>{throw Error("store unavailable")}),{...result,collected:false});
 console.log("Editor checkpoints: scoped, bounded, no quiet eviction; manual copies: receipt, provenance, metadata failure distinguished.");
})().catch(e=>{console.error(e);process.exit(1)});
