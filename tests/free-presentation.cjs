const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto"),JSZip=require("jszip");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {saveFreePresentation}=load("server/free-office.ts"),{inspectFreePresentation,verifyPresentationCopy}=load("server/office-engine.js");
const hash=b=>createHash("sha256").update(b).digest("hex");
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"folio-free-ppt-"));
 try{
 const original=await fs.readFile(path.join(__dirname,"fixtures/rich.pptx"));
 const a=await inspectFreePresentation(original);assert.equal(a.slides,2);assert(a.parts.has("ppt/charts/chart1.xml"));
 await assert.rejects(()=>fs.readFile(path.join(__dirname,"fixtures/duplicate-id.pptx")).then(inspectFreePresentation));
 const z=await JSZip.loadAsync(original);const title=await z.file("ppt/slides/slide1.xml").async("string");z.file("ppt/slides/slide1.xml",title.replace("工作量统计","工作量汇总"));
 const data=await z.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
 await fs.writeFile(path.join(dir,"Source.pptx"),original);
 const input={workspace:"test",source:"Source.pptx",name:"Copy.pptx",sha256:hash(original),data:data.toString("base64")};
 const result=await saveFreePresentation(dir,input),copy=await fs.readFile(path.join(dir,"Copy.pptx")),b=await inspectFreePresentation(copy);
 assert.equal(result.sha256,hash(copy));assert.equal(hash(await fs.readFile(path.join(dir,"Source.pptx"))),hash(original));assert.equal(b.slides,2);
 for(const [n,v] of a.parts)if(n!=="ppt/slides/slide1.xml")assert.equal(hash(b.parts.get(n)),hash(v),n);
 for(const patch of [{},{name:"Source.pptx"},{name:"SOURCE.pptx"},{name:"../escape.pptx"},{name:"stale.pptx",sha256:"0".repeat(64)},{name:"bad.pptx",data:"AAAA"}])await assert.rejects(()=>saveFreePresentation(dir,{...input,...patch}));
 const mutate=async fn=>{const q=await JSZip.loadAsync(data);await fn(q);return q.generateAsync({type:"nodebuffer",compression:"DEFLATE"})};
 for(const fn of [q=>q.remove("ppt/presentation.xml"),q=>q.file("ppt/vbaProject.bin","bad"),q=>q.file("ppt/slides/slide1.xml","<broken>"),
  async q=>q.file("ppt/slides/slide1.xml",title.replace("<p:sld ","<p:sld show=\"0\" ")),
  async q=>{const n="ppt/slides/_rels/slide1.xml.rels";q.file(n,(await q.file(n).async("string")).replace("</Relationships>",'<Relationship Id="rIdExt" Type="x" TargetMode="External" Target="https://example.invalid"/></Relationships>'));},
  async q=>{const n="ppt/charts/chart1.xml";q.file(n,(await q.file(n).async("string")).replace("</c:chartSpace>","<!-- deliberate change --></c:chartSpace>"));}])
  await assert.rejects(()=>mutate(fn).then(bytes=>verifyPresentationCopy(original,bytes)));
 console.log("Free PPTX: bounded normal/rich decks, untouched parts, original hash, collision, stale source, active/external data and changed chart refusal.");
 }finally{await fs.rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
