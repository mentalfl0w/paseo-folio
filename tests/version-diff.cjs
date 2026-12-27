const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {align,compareVersions}=load("server/version-diff.ts");
const {writeOffice}=load("server/office-service.ts");
const items=values=>values.map((text,i)=>({location:String(i),text}));
const go=(a,b)=>align(items(a),items(b)).changes.map(c=>[c.before?.text,c.after?.text]);
assert.deepEqual(go(["A","B"],["A","C","B"]),[[undefined,"C"]]);
assert.deepEqual(go(["A","B"],["B"]),[["A",undefined]]);
assert.deepEqual(go(["A","B","C"],["a","B","c"]),[["A","a"],["C","c"]]);
assert.deepEqual(go(["A","A","B"],["A","B"]),[["A",undefined]]);
const core="已复核全部 24 项记录",full="汇总："+core+"。";
assert.deepEqual(go([full],["人工说明",core]),[[undefined,"人工说明"],[full,core]]);
assert.deepEqual(go(["人工说明",core],[full]),[["人工说明",undefined],[core,full]]);
assert.equal(align([],items(Array(61).fill("x"))).partial,true);
(async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"folio-diff-"));
 async function entry(name){
  return {path:name,version:require("node:crypto").createHash("sha256").update(await fs.readFile(path.join(root,name))).digest("hex")};
 }
 try {
  for(const kind of ["docx","xlsx","pptx"]){
   const pair=[];
   for(const value of ["原文","新文"]){
    const name=value+"."+kind;
    const body=kind==="docx"?{title:"计划",blocks:[{kind:"paragraph",text:value}]}:
     kind==="xlsx"?{sheets:[{name:"清单",rows:[["事项"],[value]]}]}:
     {slides:[{title:"进展",bullets:[value]}]};
    await writeOffice(root,{kind,name,...body});
    pair.push(await entry(name));
   }
   const r=await compareVersions(root,...pair);
   assert.equal(r.changes.length,1);
   assert(r.changes[0].before.text.includes("原文")&&r.changes[0].after.text.includes("新文"));
   assert.equal(r.partial,false);
   await fs.copyFile(path.join(root,pair[1].path),path.join(root,pair[0].path));
   await assert.rejects(()=>compareVersions(root,...pair),/已变化/);
   console.log("PASS",kind,"compare and refuse external replacement");
  }
  const content="段落内容\n".repeat(130);
  for(const name of ["a.md","b.md"])await fs.writeFile(path.join(root,name),content+name);
  const a=await entry("a.md"),b=await entry("b.md");
  assert.equal((await compareVersions(root,a,b)).changes[0].before.text,"a.md");
  await fs.unlink(path.join(root,b.path));
  await assert.rejects(()=>compareVersions(root,a,b));
  console.log("PASS changes after 130 lines and missing file");
 } finally {await fs.rm(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});

const framed=align(items(["A","B","C","D","E","F"]),items(["A","b","c","D","e","F"])).changes;
assert.deepEqual(framed[0].context,{start:0,leading:"A",trailing:"D"});
assert.deepEqual(framed[1].context,framed[0].context);
assert.deepEqual(framed[2].context,{start:2,leading:"D",trailing:"F"});
assert.deepEqual(align(items(["A"]),items(["B","A"])).changes[0].context,{start:0,leading:"",trailing:"A"});
assert.deepEqual(align(items(["A","B"]),items(["A"])).changes[0].context,{start:0,leading:"A",trailing:""});
assert.equal(align(items(["A"]),items(["B"]),true).changes[0].context,undefined);
