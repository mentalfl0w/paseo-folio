const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {saveFreeWord}=load("server/free-office.ts");
const {execute}=load("server/office-engine.js");
const hash=b=>createHash("sha256").update(b).digest("hex");
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"folio-free-word-"));
 try{
  const make=text=>execute({kind:"docx",name:"Original.docx",title:"Free",blocks:[{kind:"paragraph",text}]});
  const original=await make("Original"),data=Buffer.from(await make("New content"));
  await fs.writeFile(path.join(dir,"Original.docx"),original);
  const v={workspace:"test",source:"Original.docx",name:"Edited.docx",sha256:hash(original),data:data.toString("base64")};
  const r=await saveFreeWord(dir,v);
  assert.equal(r.sha256,hash(data));assert.equal(hash(await fs.readFile(path.join(dir,r.path))),hash(data));
  assert.equal(hash(await fs.readFile(path.join(dir,v.source))),hash(original));
  for(const patch of [{},{name:"Original.docx"},{name:"ORIGINAL.docx"},{name:"../escape.docx"},{name:"bad.docx",sha256:"0".repeat(64)},{name:"bad.docx",data:"AAAA"},{name:"bad.docx",data:"AB=="},{name:"bad.docx",data:"A".repeat(6990512)}])await assert.rejects(()=>saveFreeWord(dir,{...v,...patch}));
  const mutate=async(fn)=>{let z=await JSZip.loadAsync(data);await fn(z);return (await z.generateAsync({type:"nodebuffer",compression:"DEFLATE"})).toString("base64");};
  for(const fn of [z=>z.remove("word/document.xml"),
    z=>z.file("word/embeddings/unsafe.bin","placeholder"),
    z=>z.file("word/settings.xml",'<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:documentProtection/></w:settings>'),
    z=>z.file("word/_rels/document.xml.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="https://example.invalid" TargetMode="External" Type="x"/></Relationships>'),
    z=>z.file("word/document.xml","<broken>"),
    z=>z.file("[Content_Types].xml","<Types/>")]){
    const invalid=await mutate(fn);await assert.rejects(()=>saveFreeWord(dir,{...v,name:"malformed.docx",data:invalid}));
  }
  const protectedSrc=Buffer.from(await mutate(z=>z.file("word/settings.xml",'<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:documentProtection/></w:settings>')),"base64");
  await fs.writeFile(path.join(dir,"Protected.docx"),protectedSrc);
  await assert.rejects(()=>saveFreeWord(dir,{...v,source:"Protected.docx",name:"no.docx",sha256:hash(protectedSrc)}));
  assert.deepEqual((await fs.readdir(dir)).sort(),["Edited.docx","Original.docx","Protected.docx"]);
  console.log("Free Word: valid regenerated package, source unchanged, no-clobber, stale hash, malformed/base64/active/external/protected rejection.");
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1;});
