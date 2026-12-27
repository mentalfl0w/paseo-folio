const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {saveWordCopy}=load("server/word-review.ts");
const {planWordEdits}=load("office/src/word-copy.ts");
const {execute}=load("server/office-engine.js");
const hash=b=>createHash("sha256").update(b).digest("hex");
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"folio-word-review-"));
 try{
  const bytes=await execute({kind:"docx",name:"Original.docx",title:"汇报",blocks:[{kind:"paragraph",text:"事项合计：24 项"},{kind:"paragraph",text:"保持原文"}]});
  await fs.writeFile(path.join(dir,"Original.docx"),bytes);
  const v={workspace:"test",source:"Original.docx",name:"Edited.docx",sha256:hash(bytes),edits:[{before:"事项合计",after:"汇总事项"},{before:"24 项",after:"二十四项"}]};
  const res=await saveWordCopy(dir,v),out=await fs.readFile(path.join(dir,res.path));
  assert.equal(hash(await fs.readFile(path.join(dir,v.source))),hash(bytes));
  const a=await JSZip.loadAsync(bytes),b=await JSZip.loadAsync(out);
  assert.deepEqual(Object.keys(a.files).sort(),Object.keys(b.files).sort());
  for(const k of Object.keys(a.files))if(!a.files[k].dir&&k!=="word/document.xml")assert.deepEqual(await a.file(k).async("uint8array"),await b.file(k).async("uint8array"),k);
  const source=await a.file("word/document.xml").async("string"),after=await b.file("word/document.xml").async("string");
  assert.equal(after,source.replace("事项合计：24 项","汇总事项：二十四项"));
  await assert.rejects(()=>saveWordCopy(dir,v));
  for(const [name,edits,sha256] of [["Stale.docx",v.edits,"0".repeat(64)],["WrongOld.docx",[{before:"缺失",after:"新"}],v.sha256],["Overlap.docx",[{before:"事项合计",after:"汇总事项"},{before:"合计：24",after:"共计"}],v.sha256],["Same.docx",[{before:"保持原文",after:"保持原文"}],v.sha256],["Original.docx",v.edits,v.sha256],["../escape.docx",v.edits,v.sha256]])await assert.rejects(()=>saveWordCopy(dir,{...v,name,edits,sha256}));
  const rich=await fs.readFile(path.join(__dirname,"fixtures","complex.docx"));
  await fs.writeFile(path.join(dir,"Rich.docx"),rich);
  const x=await JSZip.loadAsync(rich),orig=await x.file("word/document.xml").async("string");
  const result=await saveWordCopy(dir,{...v,source:"Rich.docx",name:"Rich-edited.docx",sha256:hash(rich),edits:[{before:"待核对",after:"已核对"}]});
  const y=await JSZip.loadAsync(await fs.readFile(path.join(dir,result.path)));let unchanged=0;
  for(const k of Object.keys(x.files))if(!x.files[k].dir&&k!=="word/document.xml"){assert.deepEqual(await x.file(k).async("uint8array"),await y.file(k).async("uint8array"),k);unchanged++;}
  assert.equal(await y.file("word/document.xml").async("string"),orig.replace("待核对","已核对"));
  for(const [before,after] of [["重复文本","去重"],["项目进度：待核对","已核对"],["保留单元格","改表格"]])assert.throws(()=>planWordEdits(orig,[{before,after}]));
  const w=(body)=>'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'</w:body></w:document>';
  assert.throws(()=>planWordEdits(w("<w:p><w:r><w:fldChar w:fldCharType='begin'/><w:t>字段</w:t></w:r></w:p>"),[{before:"字段",after:"修改"}]));
  assert.throws(()=>planWordEdits(w("<w:p><w:ins><w:r><w:t>修订</w:t></w:r></w:ins></w:p>"),[{before:"修订",after:"修改"}]));
  assert.throws(()=>planWordEdits(w("<w:p><w:r><w:t>旧</w:t></w:r></w:p>"),[{before:"旧",after:"新\n行"}]));
  assert.equal(planWordEdits(w("<w:p><w:r><w:t>甲&amp;乙</w:t></w:r></w:p>"),[{before:"甲&乙",after:"甲<乙"}]),w("<w:p><w:r><w:t>甲&lt;乙</w:t></w:r></w:p>"));
  const {textEdits}=await import("../office/word-editor/diff.mjs");
  const old={type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"原文"}]}]},next=JSON.parse(JSON.stringify(old));next.content[0].content[0].text="新文";
  assert.deepEqual(textEdits(old,next),{edits:[{before:"原文",after:"新文"}],blocked:false});
  next.content[0].content[0].marks=[{type:"bold"}];assert.equal(textEdits(old,next).blocked,true);
  console.log("Word copy: exact body-only replacement, source hash, multi-edit, conflicts, unsafe/ambiguous refusal, complex unchanged parts="+unchanged);
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1;})
