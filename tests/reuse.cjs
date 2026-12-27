const {buildSync}=require("esbuild"),assert=require("node:assert/strict");
function load(entry){
 const m={exports:{}};
 new Function("module",buildSync({entryPoints:["client/"+entry+".ts"],bundle:true,platform:"node",format:"cjs",write:false}).outputFiles[0].text)(m);
 return m.exports;
}
const {fromTask,parameters,instantiate,parseSkill,records,skillKey,instruction,workflow}=load("reuse");
const original={title:"Review {{project}}",note:"Deliver {{format}} to {{project}}",steps:[{title:"Check {{project}}",done:true}],materials:[{path:"private.docx"}],agents:["old"],state:"done",updated:17};
const f=fromTask(original);
assert.deepEqual(Object.keys(f).sort(),["id","note","steps","title"]);
assert.deepEqual(parameters(f),["project","format"]);
const args=new Map([["project","$&"],["format","PDF"]]);
const fresh=instantiate(f,args);
assert.equal(fresh.title,"Review $&");
assert.equal(fresh.note,"Deliver PDF to $&");
assert.deepEqual(fresh.steps,[{title:"Check $&",done:false}]);
assert.deepEqual(fresh.materials,[]);
assert.deepEqual(fresh.agents,[]);
assert.equal(fresh.state,"in_progress");
assert.notEqual(instantiate(f,args).id,fresh.id);
assert.throws(()=>instantiate(f,new Map()));
assert.throws(()=>instantiate(f,new Map([...args,["project","x".repeat(130)]])));
assert.equal(workflow.safeParse({...f,steps:Array(41).fill("x")}).success,false);
const s=parseSkill("\uFEFF---\r\nname: 'summary'\r\nallowed-tools: bash\r\n---\r\nRead inputs.");
assert.equal(s.title,"summary");
assert.equal(s.body,"Read inputs.");
assert.equal(parseSkill("# 核对\n检查").title,"核对");
for(const raw of ["no title","---\nname: x\n---\n","---\n# Text","# Title\n\0","# Title\n"+"a".repeat(10001)])assert.throws(()=>parseSkill(raw));
assert.deepEqual(records({[skillKey+s.id]:s,[skillKey+"other"]:s,else:s},skillKey,instruction),[s]);
