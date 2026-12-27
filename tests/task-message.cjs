const assert=require("node:assert/strict"),{buildSync}=require("esbuild");
function entry(name){
 const m={exports:{}};
 new Function("module",buildSync({entryPoints:["client/"+name+".ts"],platform:"node",bundle:true,format:"cjs",write:false}).outputFiles[0].text)(m);
 return m.exports;
}
const {taskMessage}=entry("task-message"),{taskPrompt}=entry("launch");
const refs=[{path:"表.csv",location:"文件名",excerpt:"表.csv"},{path:"说明.md",location:"第 1 行",excerpt:'标题 "文件"'},{path:"初稿.docx",location:"当前文件",excerpt:""}];
for(const end of ["优先使用内置办公工具，保留原件。","优先使用已授权的第三方工具，保留原件。"]){
 const msg=taskPrompt("请总结",refs)+"\n"+end;
 assert.deepEqual(taskMessage(msg),{text:"请总结",paths:refs.map(r=>r.path)});
 for(const s of [msg+"\n不应被折叠", msg.replace("表.csv","../表.csv"),msg.replace("表.csv","初稿.docx"),msg.replace("说明.md","a.exe"),"请总结",taskPrompt("请总结",refs),msg+msg])assert.equal(taskMessage(s),undefined);
}
console.log("Folio task reference round-trip and fallback passed");
