const assert=require("node:assert/strict"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
function load(entry){const m={exports:{}};new Function("module","require",require("esbuild").buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false}).outputFiles[0].text)(m,require);return m.exports}
const {locations}=load("server/locations.ts");
const {mapShelf}=load("client/locations.ts");
(async()=>{
 const home=await fs.mkdtemp(path.join(os.tmpdir(),"folio-test-")),root=path.join(home,"root");
 const at=p=>path.join(root,p);
 try{
  await fs.mkdir(at("sub"),{recursive:true});
  await fs.writeFile(at("a.md"),"alpha");await fs.writeFile(at("sub/a.md"),"alpha");
  const first=await locations(home,"w",root,["a.md","sub/a.md"]);
  await fs.rename(at("a.md"),at("sub/b.md"));
  const next=await load("server/locations.ts").locations(home,"w",root,["sub/a.md","sub/b.md"]);
  assert.deepEqual(next.moves,{"a.md":"sub/b.md"});
  await fs.writeFile(at("a.md"),"replacement");
  const changed=await locations(home,"w",root,["a.md","sub/b.md"]);
  assert.equal(mapShelf(first.ids,changed)("a.md"),"sub/b.md");
  await fs.rename(at("sub/b.md"),at("c.md"));
  const third=await locations(home,"w",root,["a.md","c.md"]);
  assert.equal(mapShelf(first.ids,third)("a.md"),"c.md");
  assert.deepEqual((await locations(home,"other",root,["c.md"])).moves,{});
  await fs.rename(at("c.md"),path.join(home,"outside.md"));
  await fs.symlink(path.join(home,"outside.md"),at("link.md"));
  assert.deepEqual((await locations(home,"w",root,["link.md"])).ids,{});
  console.log("PASS move, restart, same name, old path reuse, second move, workspace isolation and symlink");
 }finally{await fs.rm(home,{recursive:true,force:true})}
})()
