const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const m={exports:{}};
const js=buildSync({entryPoints:["client/chat-handoff.ts"],bundle:true,write:false,platform:"node",format:"cjs"}).outputFiles[0].text;
let expire;
new Function("module","require","setTimeout",js)(m,require,fn=>{expire=fn});
const {prepareChat,receiveChat}=m.exports;
const url="https://app.paseo.sh/";
const value={action:"upload",prompt:"meeting",draft:"",text:"meeting",filesKey:"",directory:"/a",provider:"pi",refs:[{path:"a.md",excerpt:""},{path:"sub/a.md",excerpt:"quote"}]};
const composer={prompt:"",attachments:[],agent:{provider:"pi"},
 setPrompt(text){this.prompt=text},
 addAttachment(a){this.attachments.push(a)},
 removeAttachment({itemId}){this.attachments=this.attachments.filter(a=>a.item.id!==itemId)}};
const take=(c=composer)=>receiveChat("scope","/a",c,url);
prepareChat("scope",value);
assert.equal(receiveChat("other","/a",composer,url),undefined);
assert.equal(receiveChat("scope","/b",composer,url),undefined);
assert.equal(take({...composer,agent:{provider:"omp"}}),undefined);
assert.equal(take({...composer,prompt:"foreign"}),"occupied");
assert.equal(take(),undefined);
prepareChat("scope",value);
assert.equal(take({...composer,attachments:[{}]}),"occupied");
assert.equal(take(),undefined);
prepareChat("scope",value);
composer.setPrompt=()=>{throw Error("failed")};
assert.equal(take(),"failed");
assert.deepEqual(composer.attachments,[]);
assert.equal(take(),undefined);
prepareChat("scope",value);
composer.setPrompt=t=>composer.prompt=t;
assert.equal(take(),"upload");
assert.equal(composer.prompt,"meeting");
assert.equal(composer.attachments.length,2);
assert.match(composer.attachments[1].item.identifier,/sub/);
assert.match(composer.attachments[1].item.text,/quote/);
assert.equal(take(),undefined);
prepareChat("scope",value);expire();assert.equal(take(),undefined);
console.log("PASS one-shot composer transfer, scope, existing drafts, rollback and expiration");
