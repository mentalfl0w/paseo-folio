const assert=require("node:assert/strict"),{buildSync}=require("esbuild"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
function load(entry){const m={exports:{}};new Function("module","require",buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",write:false,external:["@getpaseo/plugin","@getpaseo/plugin/server"]}).outputFiles[0].text)(m,id=>id.startsWith("@getpaseo/plugin")?{defineRpc:x=>x,defineAgentTool:x=>x}:require(id));return m.exports}
global.crypto??=require('node:crypto').webcrypto;
const {emptyPlan,scopeKey,resumeText,plans,plan,field,readLocal}=load("shared/plan.ts");
const {divide}=load("server/sections.ts");
const {bindLanguage,tr}=load("client/lang.ts");
const p={...emptyPlan(),title:"Draft",steps:[{title:"First",done:true},{title:"Second",done:false}]};
assert.deepEqual(plans({[field(p.id)]:p,another:p,"folio.plan.invalid":p}),[p]);
const key=scopeKey("a","b","d");
global.localStorage={getItem:k=>k===key?JSON.stringify(p):"bad"};
assert.deepEqual(readLocal(key),p);
for(const args of [["c","b","d"],["a","c","d"],["a","b","e"]])assert.equal(readLocal(scopeKey(...args)),undefined);
assert.match(resumeText(p,true),/Next step: Second/);
assert.doesNotMatch(resumeText(p,false),/First/);
assert.equal(resumeText({...p,state:"done"},true),"");
p.steps[1].done=true;
assert.equal(resumeText(p,false),"");
const file={path:"a.md",version:"a".repeat(64)};
assert(plan.safeParse({...p,materials:[file]}).success);
assert(!plan.safeParse({...p,materials:[file,file]}).success);
const items=["# A","test","## B","x".repeat(2000)].map(text=>({text,location:"1"}));
assert.equal(divide(items,"a.md",0).excerpt,"# A\ntest");
assert.equal(divide(items,"a.md",2).excerpt.length,1600);
assert.throws(()=>divide(items,"a.md",1));
assert(divide(Array(501).fill(items[0]),"a.md").limited);
assert.equal(divide(Array(101).fill(items[1]),"a.txt").sections.length,2);
for(const locale of ["en-US","zh-CN","fr"]){
 bindLanguage({i18n:{locale}});
 assert.equal(tr("中文","English"),locale==="zh-CN"?"中文":"English");
}
const {localizedTemplates,templateText}=load("client/commands.ts");
assert.match(templateText(localizedTemplates(true)[3],'"Draft A" Final',true),/Compare “Draft A” and “Final”/);
