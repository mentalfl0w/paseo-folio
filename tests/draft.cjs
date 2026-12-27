const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {createDraftStore}=load("server/draft.ts"),{execute}=load("server/office-engine.js");
const hash=b=>createHash("sha256").update(b).digest("hex");
(async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),"folio-drafts-")),home=path.join(tmp,"home"),dir=path.join(tmp,"work"),other=path.join(tmp,"other");
 try{
  for(const d of [home,dir,other])await fs.mkdir(d);
  const original=Buffer.from(await execute({kind:"docx",name:"Source.docx",title:"Report",blocks:[{kind:"paragraph",text:"Original"}]}));
  const edited=Buffer.from(await execute({kind:"docx",name:"Copy.docx",title:"Report",blocks:[{kind:"paragraph",text:"Edited"}]}));
  for(const d of [dir,other])await fs.writeFile(path.join(d,"Source.docx"),original);
  const input={workspace:"test",source:"Source.docx",name:"Copy.docx",sha256:hash(original),data:edited.toString("base64")};
  const start=createDraftStore(home,{entries:3,bytes:4000000});
  assert.equal(await start.get("test",dir,input.source),null);
  const first=await start.put(dir,input,null);
  assert.equal((await fs.readdir(dir)).length,1,"no file created in work");
  const root=path.join(home,"folio-drafts-v1");
  assert.equal((await fs.readdir(root)).length,1);
  if(process.platform!=="win32"){assert.equal((await fs.stat(root)).mode&0o777,0o700);assert.equal((await fs.stat(path.join(root,(await fs.readdir(root))[0]))).mode&0o777,0o600);}
  // A fresh store (new daemon instance) must see exact bytes and revision.
  const store=createDraftStore(home,{entries:3,bytes:4000000});
  const restored=await store.get("test",dir,input.source);
  assert.equal(restored.revision,first.revision);assert.equal(restored.data,input.data);assert.equal(restored.draftSha256,hash(edited));
  assert.equal(await store.get("test",other,input.source),null);assert.equal(await store.get("other",dir,input.source),null);
  await assert.rejects(()=>store.put(dir,input,null));
  await assert.rejects(()=>store.put(dir,{...input,data:"AAAA"},first.revision));
  await assert.rejects(()=>store.put(dir,{...input,sha256:"0".repeat(64)},first.revision));
  assert.equal((await store.get("test",dir,input.source)).revision,first.revision);
  const second=await store.put(dir,input,first.revision);
  assert.notEqual(second.revision,first.revision);
  assert.equal(await store.remove("test",dir,input.source,first.revision),false);
  await fs.writeFile(path.join(dir,input.source),edited);
  assert.equal((await store.get("test",dir,input.source)).sha256,hash(original),"stale draft remains recoverable as bytes, UI blocks apply");
  await assert.rejects(()=>store.put(dir,input,second.revision));
  assert.equal(await store.remove("test",other,input.source,second.revision),false);
  assert(await store.remove("test",dir,input.source,second.revision));
  assert.equal(await store.get("test",dir,input.source),null);
  await fs.writeFile(path.join(dir,input.source),original);
  // Shared format validators for Excel/PPTX, with restart after checkpoint.
  const x=Buffer.from(await execute({kind:"xlsx",name:"Data.xlsx",sheets:[{name:"Data",rows:[["Count"],[12]]}]}));
  const p=await fs.readFile(path.join(__dirname,"fixtures/rich.pptx"));
  for(const [name,bytes] of [["Data.xlsx",x],["Deck.pptx",p]]){
   await fs.writeFile(path.join(dir,name),bytes);
   const v={workspace:"test",source:name,name:"Copy-"+name,sha256:hash(bytes),data:bytes.toString("base64")};
   const a=await store.put(dir,v,null);
   const r=await createDraftStore(home).get("test",dir,name);
   assert.equal(r.revision,a.revision);assert.equal(r.draftSha256,hash(bytes));
  }
  await store.put(other,input,null);
  await assert.rejects(()=>store.put(dir,input,null),"bounded entry count");
  assert.equal(await store.get("test",dir,input.source),null);
  assert.equal(hash(await fs.readFile(path.join(dir,input.source))),hash(original));
  // Corrupt private draft must never be returned as valid content.
  const corrupt=path.join(root,(await fs.readdir(root))[0]);
  await fs.writeFile(corrupt,"{}");
  let rejected=0;
  for(const [where,source] of [[dir,"Data.xlsx"],[dir,"Deck.pptx"],[other,"Source.docx"]])try{await store.get("test",where,source)}catch{rejected++}
  assert.equal(rejected,1);
  await assert.rejects(()=>createDraftStore(dir).put(dir,input,null),"store cannot live inside workspace");
  console.log("Persistent drafts: all three Office formats, restart, namespace, original-hash binding, CAS, quota, corrupted record refusal, no publication in workspace.");
 }finally{await fs.rm(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
