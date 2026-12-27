const assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const fs=require("node:fs");
const m={exports:{}};
const source=require("esbuild").buildSync({entryPoints:["server/attachment-history.ts"],bundle:true,platform:"node",write:false}).outputFiles[0].text;
new Function("module","require",source)(m,require);
const {attachmentHistory,receipts}=m.exports;
const home=fs.mkdtempSync(join(tmpdir(),"folio-sent-"));
try{
 const makeId=n=>"upload_00000000-1111-2222-3333-44444444444"+n;
 const row=n=>JSON.stringify({item:{type:"user_message",clientMessageId:"m"+n,text:"Check"},providerPromptText:
   "Check\n\nUploaded file: 计划.txt\nPath: C:\\home\\uploads\\"+makeId(n)+"\\计划.txt\nMIME: text/plain\nSize: 7 bytes"});
 const fake=JSON.parse(row(1));fake.item.text=fake.providerPromptText;
 assert.equal(receipts(JSON.stringify(fake),1),undefined);
 assert.equal(receipts(row(1).replace("uploads","elsewhere"),1),undefined);
 assert.deepEqual(attachmentHistory(home,"A"),[]);
 const db=new DatabaseSync(join(home,"paseo.db"));
 db.exec("CREATE TABLE timeline_scopes(id,agent_id,subagent_id,active_segment_start_seq);CREATE TABLE timeline_rows(scope_id,seq_start,item_type,retired_by,client_message_id,row);INSERT INTO timeline_scopes VALUES (1,'A',NULL,2),(2,'B',NULL,0),(3,'A','child',0)");
 for(const [scope,n,retired] of [[1,1],[1,2],[1,3],[1,4,5],[2,5],[3,6]]){
   db.prepare("INSERT INTO timeline_rows VALUES(?,?,'user_message',?,?,?)").run(scope,n,retired??null,"m"+n,row(n));
 }
 db.close();
 const history=attachmentHistory(home,"A");
 assert.deepEqual(history.map(g=>g.files[0].id),[makeId(3),makeId(2)]);
 assert.deepEqual(attachmentHistory(home,"A",5),[]);
 assert.equal(attachmentHistory(home,"A",2)[0].messageId,"m2");
 assert.equal(attachmentHistory(home,"B")[0].messageId,"m5");
}finally{fs.rmSync(home,{recursive:true,force:true})}
