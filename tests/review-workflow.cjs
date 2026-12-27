const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {review}=load("server/review.ts"),{archive}=load("server/archive.ts");
const {reviewLabel,reviewRpc,changedFiles}=load("shared/review.ts");
(async()=>{
 assert.deepEqual(changedFiles([{path:"a",revision:"0",changedMs:4},{path:"b",revision:"1",changedMs:2},{path:"c",revision:"1",changedMs:3}],new Map([["a","0"]])).map(r=>r.path),["c","b"]);
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),"folio-review-")),dir=path.join(temp,"docs");
 try{
  await fs.cp("tests/fixtures/search",dir,{recursive:true});
  const access=archive(temp);
  async function run(name,op="check",extra={}){
   const input=reviewRpc.input.parse({workspace:"w",path:name,op,...extra});
   return reviewRpc.output.parse(await review(access,dir,input));
  }
  for(const name of await fs.readdir(dir)){
    const first=await run(name,"collect");
    assert.equal(first.status,"ready",name);
    assert.equal(first.receipt.decision,"pending");
    assert.equal((await run(name,"preview",{baseline:first.receipt.baseline})).version,first.version);
  }
  const name="text.md",file=path.join(dir,name);
  await fs.writeFile(file,"one\ntwo\nthree");
  const a=await run(name,"collect"),baseline=a.receipt.baseline;
  await fs.writeFile(file,"one\nsix\nthree");
  const b=await run(name,"preview",{baseline});
  assert.equal(a.size,b.size);assert.notEqual(a.version,b.version);
  assert.equal(b.changes[0].before.text,"two");assert.equal(b.changes[0].after.text,"six");
  assert.equal((await run(name,"approve",{baseline,expected:a.version})).status,"stale");
  const revise=await run(name,"revise",{baseline,expected:b.version});
  assert.deepEqual(revise.receipt.baseline,baseline);
  const ok=await run(name,"approve",{baseline,expected:b.version});
  assert.equal(reviewLabel(b,ok.receipt),"已确认此版本");
  assert.equal((await run(name,"preview",{baseline:{...baseline,id:"expired"}})).expired,true);
  await fs.writeFile(file,"changed");
  assert.match(reviewLabel(await run(name),ok.receipt),/待复核/);
  assert.equal((await run(name,"check",{expected:b.version})).status,"stale");
  assert.equal(await fs.readFile(file,"utf8"),"changed");
  await fs.writeFile(path.join(dir,"broken.docx"),"bad");
  assert.equal((await run("broken.docx","collect")).status,"invalid");
  assert.equal((await run("gone.docx","approve",{expected:a.version})).status,"missing");
  await fs.symlink(file,path.join(dir,"link.txt"));
  assert.equal((await run("link.txt")).status,"blocked");
  assert(!reviewRpc.input.safeParse({workspace:"w",op:"check",path:"../bad.txt"}).success);
  console.log("PASS review receipts, archive, office types, equal size changes, stale approvals, missing, broken and escaped paths");
 }finally{await fs.rm(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
