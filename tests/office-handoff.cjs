const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {registerWordReview}=load("server/word-review.ts");
const {wordCopyRpc,nativeList,nativeSave}=load("shared/word-review.ts");
const {review}=load("server/review.ts"),{archive}=load("server/archive.ts");
const {deliveryKey,deliveries}=load("shared/deliveries.ts");
const {execute}=load("server/office-engine.js");
const hash=data=>createHash("sha256").update(data).digest("hex");
(async()=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),"folio-handoff-")),dir=path.join(temp,"docs");
 try{
  await fs.mkdir(dir);
  const handlers=new Map(),metadata={},workspace="work";
  registerWordReview({handle:(rpc,fn)=>handlers.set(rpc.name,fn)});
  const ref={refresh:async()=>({workspaceDirectory:dir}),setMetadata:async m=>Object.assign(metadata,m)};
  const paseo={workspaces:{ref:key=>{assert.equal(key,workspace);return ref}}};
  async function call(rpc,params){
   const result=await handlers.get(rpc.name)(rpc.input.parse({workspace,...params}),{paseo});
   return rpc.output.parse(result);
  }
  const source="Plan.docx",bytes=await execute({kind:"docx",name:source,title:"Plan",blocks:[{kind:"paragraph",text:"Deliver Monday."}]});
  await fs.writeFile(path.join(dir,source),bytes);
  const draft=await call(wordCopyRpc,{source,sha256:hash(bytes),name:"Draft.docx",track:true,edits:[{before:"Monday",after:"Tuesday"}]});
  const input={source:draft.path,sha256:draft.sha256};
  const changes=await call(nativeList,input);
  assert.equal(changes.length,1);
  const saved=await call(nativeSave,{...input,choices:[true],name:"Final.docx"});
  assert.equal(deliveries(metadata).length,0);
  const file=path.join(dir,saved.path),access=archive(temp);
  const approve=()=>review(access,dir,{workspace,path:saved.path,expected:saved.sha256,op:"approve"});
  assert.equal(hash(await fs.readFile(file)),saved.sha256);
  const result=await approve();
  assert.equal(result.receipt.decision,"approved");
  const record={path:saved.path,stamp:result.stamp,at:result.receipt.at,review:result.receipt};
  assert.equal(deliveries({[deliveryKey(saved.path)]:record})[0].review.version,saved.sha256);
  await fs.writeFile(file,bytes);
  assert.equal((await approve()).status,"stale");
  assert.equal(hash(await fs.readFile(path.join(dir,source))),hash(bytes));
 }finally{await fs.rm(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
