const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {saveSheetCopy}=load("server/sheet-edit.ts");
const {execute}=load("server/office-engine.js");
const {openXlsxWorkbook}=load("office/src/xlsx-workbook.ts");
const hash=b=>createHash("sha256").update(b).digest("hex");
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"folio-sheet-edit-"));
 try{
  const bytes=await execute({kind:"xlsx",name:"Original.xlsx",sheets:[{name:"Data",rows:[["项目","数量"],["资料",12],["复核",7],["合计",{formula:"SUM(B2:B3)"}]]},{name:"Other",rows:[["保持",42]]}]});
  await fs.writeFile(path.join(dir,"Original.xlsx"),bytes);
  const v={workspace:"test",source:"Original.xlsx",name:"Edited.xlsx",sha256:hash(bytes),edits:[{sheet:"Data",cell:"B2",before:"12",value:16},{sheet:"Data",cell:"A3",before:"复核",value:"已复核"}]};
  const res=await saveSheetCopy(dir,v),out=await fs.readFile(path.join(dir,res.path));
  assert.equal(hash(await fs.readFile(path.join(dir,v.source))),hash(bytes));
  const a=await JSZip.loadAsync(bytes),b=await JSZip.loadAsync(out);
  assert.deepEqual(Object.keys(a.files).filter(k=>!a.files[k].dir).sort(),Object.keys(b.files).filter(k=>!b.files[k].dir).sort());
  for(const k of Object.keys(a.files))if(!a.files[k].dir&&!["xl/worksheets/sheet1.xml","xl/workbook.xml"].includes(k))assert.deepEqual(await a.file(k).async("uint8array"),await b.file(k).async("uint8array"),k);
  const w=await openXlsxWorkbook(out),d=await w.readSheet(w.sheets[0]);assert.equal(d.cells.find(c=>c.reference==="B2").rawValue,"16");assert.equal(d.cells.find(c=>c.reference==="B2").type,"number");assert.equal(d.cells.find(c=>c.reference==="A3").displayedValue,"已复核");assert.equal(d.cells.find(c=>c.reference==="B4").formula,"SUM(B2:B3)");
  await assert.rejects(()=>saveSheetCopy(dir,v)); // no overwrite
  for(const [name,edits,sha256] of [
   ["Stale.xlsx",v.edits,"0".repeat(64)],
   ["Formula.xlsx",[{sheet:"Data",cell:"B4",before:"",value:0}],v.sha256],
   ["WrongType.xlsx",[{sheet:"Data",cell:"B2",before:"12",value:"16"}],v.sha256],
   ["WrongOld.xlsx",[{sheet:"Data",cell:"B2",before:"13",value:16}],v.sha256],
   ["NoBlank.xlsx",[{sheet:"Data",cell:"C2",before:"",value:"new"}],v.sha256],
   ["Duplicate.xlsx",[v.edits[0],v.edits[0]],v.sha256],
   ["TwoSheets.xlsx",[v.edits[0],{sheet:"Other",cell:"B1",before:"42",value:44}],v.sha256],
   ["FormulaInput.xlsx",[{sheet:"Data",cell:"B2",before:"12",value:"=SUM(B2:B3)"}],v.sha256],
   ["Original.xlsx",v.edits,v.sha256],
   ["../escape.xlsx",v.edits,v.sha256]
  ])await assert.rejects(()=>saveSheetCopy(dir,{...v,name,edits,sha256}));
  assert.equal(hash(await fs.readFile(path.join(dir,v.source))),hash(bytes));
  assert.deepEqual((await fs.readdir(dir)).sort(),["Edited.xlsx","Original.xlsx"]);
  // Complex independent fixture: rich formatting, conditional formatting, comments, hidden sheet, image, merged ranges.
  const fixture=await fs.readFile(path.join(__dirname,"fixtures","complex.xlsx"));
  await fs.writeFile(path.join(dir,"Complex.xlsx"),fixture);
  const complex={workspace:"test",source:"Complex.xlsx",name:"Complex-edited.xlsx",sha256:hash(fixture),edits:[{sheet:"清单",cell:"B2",before:"12",value:16}]};
  const edited=await saveSheetCopy(dir,complex);
  const x=await JSZip.loadAsync(fixture),y=await JSZip.loadAsync(await fs.readFile(path.join(dir,edited.path)));
  let unchanged=0;for(const k of Object.keys(x.files))if(!x.files[k].dir&&!["xl/worksheets/sheet1.xml","xl/workbook.xml"].includes(k)){assert.deepEqual(await x.file(k).async("uint8array"),await y.file(k).async("uint8array"),k);unchanged++;}
  for(const [name,edit] of [["Merged.xlsx",{sheet:"清单",cell:"C2",before:"保留合并",value:"修改"}],["Hidden.xlsx",{sheet:"内部",cell:"B1",before:"42",value:44}]]){
    await assert.rejects(()=>saveSheetCopy(dir,{...complex,name,edits:[edit]}));
  }
  console.log("Sheet value-only copy: typed values, exact unchanged parts, original hash, no-op/conflict/refusal, complex preserved parts="+unchanged);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;})
