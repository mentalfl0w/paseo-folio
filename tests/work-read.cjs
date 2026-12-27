const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {readDocument,registerRead}=load("server/work-read.ts");
const {writeOffice}=load("server/office-service.ts");
(async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"folio-read-"));
 try {
  const text="甲".repeat(1099)+"😀"+"乙".repeat(1500);
  await fs.writeFile(path.join(root,"a.md"),text+"\n末尾");
  let p=await readDocument(root,{path:"a.md",offset:0,limit:1}),acc=p.items.map(x=>x.text),version=p.version;
  while(p.nextOffset!==null){p=await readDocument(root,{path:"a.md",offset:p.nextOffset,limit:1,version});acc.push(...p.items.map(x=>x.text))}
  assert.equal(acc.join(""),text+"末尾");assert.equal(p.partial,false);
  await assert.rejects(()=>readDocument(root,{path:"a.md",offset:1,limit:1}));
  await fs.appendFile(path.join(root,"a.md"),"改");
  await assert.rejects(()=>readDocument(root,{path:"a.md",offset:1,limit:1,version}));
  await assert.rejects(()=>readDocument(root,{path:"../outside.md",offset:0,limit:1}));
  if(process.platform!=="win32"){await fs.symlink(path.join(root,"a.md"),path.join(root,"alias.md"));await assert.rejects(()=>readDocument(root,{path:"alias.md",offset:0,limit:1}))}
  await writeOffice(root,{kind:"docx",name:"Report.docx",title:"报告",blocks:[{kind:"paragraph",text:"源数据"}]});
  await writeOffice(root,{kind:"xlsx",name:"Data.xlsx",sheets:[{name:"数值",rows:[["数值"],[1],[{formula:"SUM(A2:A2)"}]]}]});
  await writeOffice(root,{kind:"pptx",name:"Slides.pptx",slides:[{title:"进展",bullets:["核对"]}]});
  for(const [name,val] of [["Report.docx","源数据"],["Data.xlsx","SUM(A2:A2)"],["Slides.pptx","进展"]]){
    const result=await readDocument(root,{path:name,offset:0,limit:40});
    assert.ok(result.items.some(i=>i.text.includes(val)),name);
    assert.equal(result.nextOffset,null);
  }
  let hook;registerRead({addHook:(_,fn)=>hook=fn});
  const agent={id:"a",workspaceId:"w",cwd:root,metadata:{"folio.office":true}},ctx={agent,signal:new AbortController().signal,paseo:{workspaces:{ref:()=>({refresh:async()=>({workspaceDirectory:root}),setMetadata:async()=>{}})},agents:{ref:()=>({refresh:async()=>({agent})})}}};
  const request={agentId:"a",workspaceId:"w",cwd:root,purpose:"interactive",metadata:{"folio.office":true},capabilities:{tools:true,disabledTools:[]},tools:[]};
  assert.equal(await hook({request:{...request,metadata:{}}},ctx),undefined);
  const tool=(await hook({request},ctx)).tools[0];
  assert.equal((await tool.execute({path:"a.md",offset:0,limit:1},{...ctx,agent:{...agent,id:"wrong"}})).isError,true);
  assert.equal(JSON.parse((await tool.execute({path:"a.md",offset:0,limit:1},ctx)).text).path,"a.md");
  agent.metadata["folio.office"]=false;
  assert.equal((await tool.execute({path:"a.md",offset:0,limit:1},ctx)).isError,true);
  console.log("Document paging, version consistency, format validation and authorization passed");
 }finally{await fs.rm(root,{recursive:true,force:true})}
})()
