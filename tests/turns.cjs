const assert = require("node:assert/strict");
const js = require("esbuild").buildSync({
  entryPoints: ["client/turns.ts"],
  write: false,
  bundle: true,
  format: "cjs",
}).outputFiles[0].text;
const mod = { exports: {} };
new Function("module", js)(mod);
const { turns, resultKey, withRecordedWrites } = mod.exports;
const user = (text) => ({ type: "user_message", text });
const write = (filePath) => ({
  type: "tool_call",
  status: "completed",
  detail: { type: "write", filePath },
});
const events = [
  write("a.md"),
  user("续改"),
  write("a.md"),
  write("b.csv"),
  user('引用 "c.csv"'),
  { type: "provider_switch" },
  user("旧"),
].map((item, i) => ({ item, seqStart: 10 - i }));
const rows = turns(events, "/work", true);
assert.equal(rows.length, 2);
assert.deepEqual(
  rows.map((r) => r.writes),
  [["a.md"], ["a.md", "b.csv"]],
);
assert.deepEqual(rows[1].updated, ["a.md"]);
assert.deepEqual(rows[0].inputs, []);
assert.deepEqual(rows[1].inputs, ["c.csv"]);
assert.equal(
  new Set(rows.map((r) => resultKey("agent", "a.md", r.source.turn))).size,
  2,
);
assert.equal(turns(events.slice(0, 1), "/work", true).length, 0);
assert.deepEqual(turns(events, "/work", false)[0].writes, []);
const instruction = require("esbuild").buildSync({entryPoints:["shared/office-task.ts"],bundle:true,format:"cjs",write:false}).outputFiles[0].text;
const office = {exports:{}};
new Function("module",instruction)(office);
const plan = turns([{item:user('引用 "source.csv"\n\n'+office.exports.officeInstruction),seqStart:3}],"/work",true)[0];
assert.deepEqual(plan.inputs,["source.csv"]);
assert.equal(plan.title,'引用 "source.csv"');

const receipt = (agent,path,turn,origin="writes")=>({agent,path,origin,source:{turn,inputs:["source.csv"],parent:null}});
const generic = turns([{item:{type:"assistant_message",text:"[输出](输出.docx)"},seqStart:4},{item:user("任务"),seqStart:3}],"/work",true);
const restored=withRecordedWrites(generic,[receipt("a","输出.docx",3),receipt("b","wrong.docx",3),receipt("a","old.docx",1),receipt("a","link.docx",3,"links")],"a");
assert.deepEqual(restored[0].writes,["输出.docx"]);
assert.deepEqual(restored[0].inputs,["source.csv"]);
assert.deepEqual(restored[0].links,[]);
console.log("turn tests passed");

