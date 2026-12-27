const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const source=buildSync({
  stdin:{contents:'export {addToolActivity} from "./client/tool-activity";export {changeDisplay} from "./client/display";',resolveDir:process.cwd()},bundle:true,platform:"node",format:"cjs",write:false,
  external:["react"],
}).outputFiles[0].text;
const m={exports:{}};
new Function("module","require",source)(m,require);
let active=false,registered,changed;
const dispose=m.exports.addToolActivity({
  sidebarView:{
    isActive:id=>active&&id==="office",
    subscribe:fn=>{changed=fn;return ()=>{changed=undefined;};}
  },
  addTimelineTransformer:t=>{
    assert(!registered);
    assert.equal(t.query.itemType,"tool_call");
    registered=t;
    return ()=>{registered=undefined;};
  },
});
assert(!registered);
active=true;changed();changed();
const hash="a".repeat(64);
const read={path:"资料.md",items:[],version:hash,partial:false,nextOffset:null};
const call=(tool,r)=>({
  type:"tool_call",name:"other",callId:"1",status:"completed",error:null,
  mcp:{server:"paseo",tool},detail:{type:"plain_text",label:"paseo / "+tool,text:JSON.stringify(r)}
});
const item=call("folio_read",read);
const run=(item,phase="complete")=>registered.transform({item,phase});
assert.deepEqual(run(item),{items:[]});
assert(!run(call("folio_read",{...read,nextOffset:1})));
assert(!run(call("folio_search",{hits:[],skipped:2,partial:false,checked:1})));
assert.deepEqual(run(call("folio_search",{hits:[],skipped:0,partial:false,checked:1})),{items:[]});
const write=call("folio_office",{path:"副本.docx",size:934,sha256:hash,replayed:false,collected:true});
write.detail.text+="\n在回复中使用相对路径链接 [打开文件](副本.docx)。";
assert.deepEqual(run(write),{items:[]});
assert(!run(item,"streaming"));
for(const changes of [
  {mcp:undefined,name:"folio_read"},{mcp:{server:"external",tool:"folio_read"}},
  {mcp:{server:"paseo",tool:"render_ui"}},{agentMessage:{}},{error:"error"},{metadata:{isError:true}},
  {status:"running"},{status:"canceled"},{status:"failed"},{metadata:{permission:"requested"}},
  {detail:{type:"plain_text",text:"未授权"}},{detail:{type:"read",filePath:"资料.md"}},
  {detail:{type:"plain_text",text:JSON.stringify({...read,isError:true})}},
  {detail:{type:"plain_text",text:JSON.stringify({...read,path:"../资料.md"})}},
])assert(!run({...item,...changes}));
active=false;changed();assert(!registered);
active=true;changed();assert(registered);
const prior=registered;
m.exports.changeDisplay(false);
assert(!registered&&!prior.transform({item,phase:"complete"}));
m.exports.changeDisplay(true);
assert(registered);
dispose();assert(!registered&&!changed);
m.exports.changeDisplay(false);m.exports.changeDisplay(true);
assert(!registered);
console.log("Folio timeline: verified receipts, partial results, plugin fallback and office mode teardown passed");
