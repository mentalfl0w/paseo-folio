const assert=require("node:assert/strict"),{buildSync}=require("esbuild");
const m={exports:{}};
new Function("module",buildSync({entryPoints:["client/answer.ts"],platform:"node",bundle:true,format:"cjs",write:false}).outputFiles[0].text)(m);
const {answer}=m.exports;
const row=(n,type,text,attachments)=>({seqStart:n,seqEnd:n,item:{type,text,attachments}});
const a=[row(1,"user_message","原问题"),row(2,"assistant_message","旧回答"),
  row(3,"user_message","新问题",[{}]),row(4,"assistant_message","第一段"),row(5,"tool_call","不是正文"),row(6,"assistant_message","第二段")];
assert.deepEqual(answer([...a].reverse()),{seq:3,regenerated:false,question:"新问题",attached:true,body:"第一段\n\n第二段"});
assert.equal(answer(a,4),undefined);
assert.equal(answer(a,0,[{retireFromSeq:3,seq:7}]).body,"旧回答");
assert.equal(answer([...a,row(7,"provider_switch","")]),undefined);
assert.equal(answer([...a,row(7,"user_message","下一轮")]),undefined);
assert.equal(answer([]),undefined);
console.log("PASS latest complete answer, retired turns and provider boundaries");

const retry=[row(7,"user_message",m.exports.retryText),row(8,"assistant_message","重写")];
assert.equal(answer([...a,...retry]).question,"新问题");
assert.equal(answer(retry).question,"");
assert.equal(answer([...a,...retry]).body,"重写");
