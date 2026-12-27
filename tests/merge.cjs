const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {mergeVersions,previewMerge}=load("server/merge.ts");
const {execute,executeMerge}=load("server/office-engine.js");
const {mergeWord}=load("office/src/merge-word.ts");
const hash=b=>createHash("sha256").update(b).digest("hex");
const doc=lines=>execute({kind:"docx",name:"file.docx",title:"计划",blocks:lines.map(text=>({kind:"paragraph",text}))});
async function lines(data){
 const z=await JSZip.loadAsync(data);
 const xml=await z.file("word/document.xml").async("string");
 return [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map(m=>m[1]);
}
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"folio-merge-"));
 try{
  async function pair(ext,a,b){
   const before={path:"manual."+ext,version:hash(a)},after={path:"ai."+ext,version:hash(b)};
   await fs.writeFile(path.join(dir,before.path),a);await fs.writeFile(path.join(dir,after.path),b);
   const meta={
    ["folio.copy."+before.path]:{path:before.path,source:"first."+ext,sha256:hash(a),sourceSha256:"1".repeat(64),at:1,size:a.length,mode:"free"},
    ["folio.result.agent:"+after.path+":2"]:{path:after.path,origin:"writes",agent:"agent",source:{inputs:[before.path],parent:before.path,turn:2},at:2,receipt:{sha256:hash(b),sourceSha256:hash(a),size:b.length}}
   };
   return async (decisions,name="merged."+ext,records=meta,rewrites)=>{
    const input={workspace:"w",before,after,name,decisions,rewrites};
    const files=await fs.readdir(dir);
    const preview=await previewMerge(dir,input,records);
    assert.deepEqual(await fs.readdir(dir),files);
    const r=await mergeVersions(dir,input,records);
    assert.equal(hash(Buffer.from(preview.data,"base64")),r.sha256);
    const bytes=await fs.readFile(path.join(dir,name));
    assert.equal(r.accepted,decisions.filter(Boolean).length);
    assert.equal(r.sha256,hash(bytes));return bytes;
   }
  }
  const human=await doc(["原始标题","保留我的修改","结束"]),ai=await doc(["改进标题","不应覆盖","结束"]);
  const save=await pair("docx",human,ai);
  assert.deepEqual(await lines(await save([true,false],"rewrite.docx",undefined,{0:"新标题"})),["计划","新标题","保留我的修改","结束"]);
  await assert.rejects(()=>save([true]));
  await assert.rejects(()=>save([true,false],"wrong.docx",{}));
  assert.deepEqual(await lines(await save([true,false])),["计划","改进标题","保留我的修改","结束"]);
  assert.equal(hash(await save([false,false],"none.docx")),hash(human));
  await assert.rejects(()=>save([true,true]));
  assert.deepEqual(await lines(await save([true,true],"all.docx")),await lines(ai));
  await fs.writeFile(path.join(dir,"manual.docx"),ai);
  await assert.rejects(()=>save([true,true],"changed.docx"));
  const revise=await pair("docx",await doc(["甲","删除此段","乙","丙"]),await doc(["甲","乙","增加内容","丙"]));
  assert.deepEqual(await lines(await revise([false,true],"insert.docx")),["计划","甲","删除此段","乙","增加内容","丙"]);
  assert.deepEqual(await lines(await revise([true,false],"delete.docx")),["计划","甲","乙","丙"]);
  // A replacement inside a bold run and a distant single-character edit.
  // The latter is ambiguous if all paragraphs are shortened indiscriminately.
  async function richCopy(time,years){
   const source=await doc(["发送时间",...Array.from({length:145},(_,i)=>"第一组材料 "+i),"回访记录保留"+years+"年。"]);
   const zip=await JSZip.loadAsync(source),part="word/document.xml";
   const original=await zip.file(part).async("string");
   zip.file(part,original.replace("发送时间",'首批样品将在</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>'+time+'</w:t></w:r><w:r><w:t>送达。'));
   return zip.generateAsync({type:"nodebuffer"});
  }
  const base=await richCopy("周四上午","一"),proposal=await richCopy("周三下午","三");
  const rich=await pair("docx",base,proposal);
  const merged=await JSZip.loadAsync(await rich([true,true],"rich.docx")),source=await JSZip.loadAsync(base);
  for(const [key,file] of Object.entries(source.files)){
    if(file.dir)continue;
    if(key==="word/document.xml"){
      const original=await file.async("string");
      assert.equal(await merged.file(key).async("string"),original.replace("周四上午","周三下午").replace("回访记录保留一年","回访记录保留三年"));
    }else assert.deepEqual(await merged.file(key).async("uint8array"),await file.async("uint8array"));
  }
  assert.equal(hash(await fs.readFile(path.join(dir,"manual.docx"))),hash(base));
  assert.equal(hash(await fs.readFile(path.join(dir,"ai.docx"))),hash(proposal));
  const many=Array.from({length:24},(_,i)=>"事项 "+i+" 待定");
  const next=many.map(t=>t.replace("待定","已确认"));
  next.splice(6,0,"新增一项");next.splice(20,1);
  const multi=await pair("docx",await doc(many),await doc(next));
  const diff=load("server/version-diff.ts").align(...[many,next].map(values=>values.map(text=>({text,location:""}))));
  assert(diff.changes.length>12);
  assert.deepEqual(await lines(await multi(diff.changes.map(()=>true),"multi.docx")),["计划",...next]);
  const book=x=>execute({kind:"xlsx",name:"x.xlsx",sheets:[{name:"明细",rows:[["数值"],[x],[x+2]]}]});
  async function explicitNumbers(bytes){
    const pack=await JSZip.loadAsync(bytes),part="xl/worksheets/sheet1.xml";
    const xml=await pack.file(part).async("string");
    const changed=xml.replace(/<c r="A[23]"/g,'$& t="n"');
    assert.notEqual(changed,xml);
    pack.file(part,changed);
    return pack.generateAsync({type:"nodebuffer"});
  }
  const sheet=await pair("xlsx",await explicitNumbers(await book(5)),await explicitNumbers(await book(8)));
  const z=await JSZip.loadAsync(await sheet([true,false]));
  const table=await z.file("xl/worksheets/sheet1.xml").async("string");
  assert(table.includes("<v>8</v>")&&table.includes("<v>7</v>"));
  const ppt=x=>execute({kind:"pptx",name:"p.pptx",slides:[{title:x+"第一页",bullets:["保持内容"]},{title:x+"第二页",bullets:["保持内容"]}]});
  const slides=await pair("pptx",await ppt("旧"),await ppt("新"));
  const zip=await JSZip.loadAsync(await slides([true,false]));
  assert((await zip.file("ppt/slides/slide1.xml").async("string")).includes("新第一页"));
  assert((await zip.file("ppt/slides/slide2.xml").async("string")).includes("旧第二页"));
  console.log("PASS selective Word edit, insert, delete, reject all, stale and collision; Excel and PowerPoint mixed choices");
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
