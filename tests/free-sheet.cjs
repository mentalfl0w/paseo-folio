const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {saveFreeSheet}=load("server/free-office.ts"),{execute,inspectFreeSheet}=load("server/office-engine.js"),{localSheetFormula}=load("office/src/free-sheet.ts");
const hash=b=>createHash("sha256").update(b).digest("hex");
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"folio-free-sheet-"));
 try{
  const make=n=>execute({kind:"xlsx",name:"Source.xlsx",sheets:[{name:"事项",rows:[["项目","数量"],["校对",n],["合计",{formula:"SUM(B2:B2)"}]]},{name:"补充",rows:[["项目","数量"],["草稿",3]]}]});
  const original=await make(12),out=Buffer.from(await make(16));
  await fs.writeFile(path.join(dir,"Source.xlsx"),original);
  assert.equal((await inspectFreeSheet(original)).length,2);
  const v={workspace:"test",source:"Source.xlsx",name:"Copy.xlsx",sha256:hash(original),data:out.toString("base64")};
  const result=await saveFreeSheet(dir,v);assert.equal(result.sha256,hash(out));assert.equal(hash(await fs.readFile(path.join(dir,v.source))),hash(original));
  assert.equal(hash(await fs.readFile(path.join(dir,v.name))),hash(out));
  for(const patch of [{},{name:"Source.xlsx"},{name:"SOURCE.xlsx"},{name:"../escape.xlsx"},{name:"stale.xlsx",sha256:"0".repeat(64)},{name:"bad.xlsx",data:"AAAA"},{name:"bad.xlsx",data:"AB=="}])await assert.rejects(()=>saveFreeSheet(dir,{...v,...patch}));
  const mutate=async(fn)=>{let z=await JSZip.loadAsync(out);await fn(z);return (await z.generateAsync({type:"nodebuffer",compression:"DEFLATE"})).toString("base64");};
  const repl=async(z,n,a,b)=>z.file(n,(await z.file(n).async("string")).replace(a,b));
  for(const fn of [z=>z.remove("xl/workbook.xml"),z=>z.file("xl/charts/chart1.xml","<chart/>"),z=>z.file("xl/worksheets/sheet1.xml","<broken>"),
   z=>repl(z,"xl/workbook.xml",/<sheet(?= )/,'<sheet state="hidden"'),z=>repl(z,"xl/workbook.xml",'</workbook>','<workbookProtection lockStructure="1"/></workbook>'),
   z=>repl(z,"xl/worksheets/sheet1.xml","SUM(B2:B2)","SUM(Other!B2:B2)"),
   z=>z.file("xl/_rels/workbook.xml.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="https://example.invalid" TargetMode="External" Type="x"/></Relationships>')]){
    const invalid=await mutate(fn);await assert.rejects(()=>saveFreeSheet(dir,{...v,name:"invalid.xlsx",data:invalid}));
  }
  for(const f of ["SUM(B2:B3)","B2*C2","ROUND(B2/3,2)","A1+$B$2"])assert(localSheetFormula(f),f);
  for(const f of ["SUM(Other!B2:B3)","WEBSERVICE(A1)","A1000000","SUM(A1:XFD1)","INDIRECT(A1)","[external]Sheet!A1"])assert(!localSheetFormula(f),f);
  const fixture=path.join(__dirname,"fixtures");
  const local=await fs.readFile(path.join(fixture,"local.xlsx"));const parsed=await inspectFreeSheet(local);assert.equal(parsed.length,2);assert(parsed[0].mergedRanges.includes("A7:D7"));
  for(const name of ["cross.xlsx","hidden.xlsx","chart.xlsx"])await assert.rejects(()=>fs.readFile(path.join(fixture,name)).then(inspectFreeSheet));
  console.log("Free Excel: valid bounded multi-sheet copy; source hash/no-clobber; formula, hidden, charts, malformed, external and protected refusal.");
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
