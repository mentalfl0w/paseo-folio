const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
const {officeSpec,officeProposals,officeInstruction}=load("shared/office-task.ts");
const {writeOffice,registerOffice}=load("server/office-service.ts");
const docs=[
 {kind:"docx",name:"Report.docx",title:"项目进展报告",blocks:[{kind:"heading",text:"工作进展"},{kind:"paragraph",text:"第一阶段已完成校对。"}]},
 {kind:"xlsx",name:"Data.xlsx",sheets:[{name:"费用",rows:[["月份","费用"],["一月",18],["二月",20],["合计",{formula:"SUM(B2:B3)"}]]}]},
 {kind:"pptx",name:"Slides.pptx",slides:[{title:"项目进展",bullets:["第一批资料已校对","待复核"]},{title:"下一步",bullets:["完善交接记录","确认最终稿"]}]}
];
(async()=>{
 const dir=process.env.FOLIO_OUTPUT||await fs.mkdtemp(path.join(os.tmpdir(),"folio-office-test-"));
 try{
  for(const d of docs){assert.equal(officeSpec.safeParse(d).success,true);await writeOffice(dir,d)}
  const spec=[{kind:"replace",source:"Report.docx",name:"Report-revised.docx",before:"第一阶段已完成校对。",after:"两阶段均已完成校对。"},
  {kind:"cell",source:"Data.xlsx",name:"Data-revised.xlsx",sheet:"费用",cell:"B2",before:"18",value:28},
  {kind:"replace",source:"Slides.pptx",name:"Slides-revised.pptx",slide:2,before:"• 确认最终稿",after:"• 完成最终稿"}];
  for(const v of spec)await writeOffice(dir,v);
  await assert.rejects(()=>writeOffice(dir,docs[0]));
  await assert.rejects(()=>writeOffice(dir,{...spec[0],name:"Bad.docx",before:"不存在"}));
  await assert.rejects(()=>writeOffice(dir,{...spec[1],name:"Bad.xlsx",before:"999"}));
  for(const name of ["../escape.docx","/tmp/out.docx","a/b.docx","Report.pdf"])assert.equal(officeSpec.safeParse({...docs[0],name}).success,false);
  assert.equal(officeSpec.safeParse({...docs[1],sheets:[{name:"bad",rows:[[{formula:"WEBSERVICE(A1)"}]]}]}).success,false);
  const msg={item:{type:"assistant_message",text:"~~~folio-office\n"+JSON.stringify(docs[0])+"\n~~~"}};
  assert.equal(officeProposals([msg,{item:{type:"user_message"}}]).length,1);
  assert.equal(officeProposals([{item:{type:"user_message"}},msg]).length,0);
  const out={...docs[0],name:"Rpc.docx"};
  const agent={id:"a",workspaceId:"w",cwd:dir,status:"idle",metadata:{"folio.office":true}};
  const entries=[{seqStart:2,seqEnd:2,item:{type:"assistant_message",text:"~~~folio-office\n"+JSON.stringify(out)+"\n~~~"}},{seqStart:1,seqEnd:1,item:{type:"user_message",text:'引用 "source.csv"\n\n'+officeInstruction}}];
  let rpc,hook,meta;
  const wr={refresh:async()=>({workspaceDirectory:dir}),setMetadata:async m=>meta=m};
  const paseo={workspaces:{ref:()=>wr},agents:{ref:()=>({refresh:async()=>({agent}),timeline:{refetch:async()=>({agentId:"a",entries})}})}};
  registerOffice({handle:(_,fn)=>rpc=fn,addHook:(_,fn)=>hook=fn});
  const input={workspace:"w",agent:"a",turn:1,spec:out};
  await assert.rejects(()=>rpc({...input,turn:0},{paseo}));
  await assert.rejects(()=>rpc({...input,spec:{...out,name:"Other.docx"}},{paseo}));
  assert.equal((await rpc(input,{paseo})).path,"Rpc.docx");
  assert.deepEqual(Object.values(meta)[0].source.inputs,["source.csv"]);
  const request={workspaceId:"w",agentId:"a",cwd:dir,purpose:"interactive",metadata:{"folio.office":true},capabilities:{tools:true,disabledTools:[]},tools:[]};
  assert.equal(await hook({request:{...request,metadata:{}}},{paseo}),undefined);
  assert.equal(await hook({request:{...request,background:true}},{paseo}),undefined);
  for(const route of ["external","builtin"]){
    const guided={...request,metadata:{...request.metadata,"folio.route":route,"folio.guide":1}};
    const fallback=(await hook({request:guided},{paseo})).tools[0];
    assert.match(fallback.description,route==="external"?/第三方能力优先/:/办公工具可用时/);
    const system=(await hook({request:{...guided,capabilities:{...request.capabilities,appendSystemPrompt:true}}},{paseo})).tools[0];
    assert.doesNotMatch(system.description,/folio-office/);
  }
  const tool=(await hook({request},{paseo})).tools[0];
  const ctx={agent,paseo,signal:new AbortController().signal};
  const direct={...out,name:"Direct.docx"};
  assert.equal((await tool.execute({spec:direct},{...ctx,agent:{...agent,id:"wrong"}})).isError,true);
  assert.match((await tool.execute({spec:direct},ctx)).text,/Direct.docx/);
  assert.match((await tool.execute({spec:direct},ctx)).text,/"replayed":true/);
  assert.equal((await tool.execute({spec:{...direct,title:"changed"}},ctx)).isError,true);
  const {continuePrompt}=load("shared/continuation.ts");
  const marked="Earlier.docx";
  entries.splice(0,entries.length,{seqStart:5,seqEnd:5,item:{type:"user_message",text:continuePrompt("生成 Word 和 Excel",[[1,marked]])}});
  const duplicate=await tool.execute({spec:{...direct,name:marked}},ctx);
  assert.equal(duplicate.isError,true);
  assert.match(duplicate.text,/这个文件已完成/);
  await assert.rejects(fs.stat(path.join(dir,marked)),{code:"ENOENT"});
  console.log("PASS continuation denies recreating completed target even when missing");
  console.log("Office create/edit, RPC provenance, tool gating and safety passed",dir);
 }finally{if(!process.env.FOLIO_OUTPUT)await fs.rm(dir,{recursive:true,force:true})}
})()
