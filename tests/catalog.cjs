const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {catalog}=load('server/catalog.ts');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"folio-catalog-"));
 try{
  for(const sub of ['资料','.private','node_modules'])await fs.mkdir(path.join(dir,sub));
  for(const name of ['说明.md','资料/说明.md','表格.xlsx','~$表格.xlsx','隐藏.ts','.private/说明.md','node_modules/test.txt'])await fs.writeFile(path.join(dir,name),'示例');
  await fs.symlink(path.join(dir,'资料'),path.join(dir,'alias'));
  const out=await catalog(dir);
  assert.equal(out.partial,false);
  assert.deepEqual(new Set(out.paths),new Set(['说明.md','资料/说明.md','表格.xlsx']));
  await fs.unlink(path.join(dir,'说明.md'));
  assert.equal((await catalog(dir)).paths.length,2);
  console.log('PASS directory listing, nested names, removed files, ignored folders, symlinks');
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})()
