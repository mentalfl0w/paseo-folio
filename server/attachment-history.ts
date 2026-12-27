import {join} from "node:path";
import {lstatSync} from "node:fs";
import {historyGroup,sentFiles,type HistoryGroup,type SentFile} from "../shared/attachment";

// 0.22 omits ordinary uploaded files from the public timeline projection.
// Isolate the read-only adapter here. Never treat pasted prompt text as a receipt.
export function receipts(row:string,seq:number){
 const {item,providerPromptText}=JSON.parse(row);
 if(item?.type!=="user_message"||!item.clientMessageId||typeof item.text!=="string")return;
 const files:SentFile[]=[];
 function add(file:unknown,path:unknown){
   const parsed=sentFiles.element.safeParse(file);
   if(!parsed.success||typeof path!=="string")return;
   const f=parsed.data;
   if(!path.replaceAll("\\","/").endsWith("/uploads/"+f.id+"/"+f.fileName))return;
   if(!files.some(x=>x.id===f.id))files.push(f);
 }
 if(typeof providerPromptText==="string"&&providerPromptText.startsWith(item.text)){
   const suffix=providerPromptText.slice(item.text.length);
   for(const m of suffix.matchAll(/(?:^|\n)Uploaded file: ([^\r\n]+)\nPath: ([^\r\n]+[\\/](upload_[a-f0-9-]{36})[\\/][^\r\n]+)\nMIME: [^\r\n]+\nSize: (\d+) bytes(?=\n|$)/g)){
     add({fileName:m[1],id:m[3],size:Number(m[4])},m[2]);
   }
 }
 if(Array.isArray(item.images))for(const image of item.images)add(image,image?.path);
 return historyGroup.safeParse({messageId:item.messageId??item.clientMessageId,files,seq}).data;
}

type Database={prepare(sql:string):{iterate(...args:unknown[]):Iterable<{row:string;seq_start:number}>};close():void};
export function attachmentHistory(home:string,agent:string,seq?:number):HistoryGroup[]{
 let db:Database|undefined;
 try{
   const path=join(home,"paseo.db");
   if(!lstatSync(path).isFile())return [];
   const sqlite=process.getBuiltinModule("node:sqlite") as {DatabaseSync:new(path:string,options:{readOnly:true})=>Database}|undefined;
   if(!sqlite)return [];
   db=new sqlite.DatabaseSync(path,{readOnly:true});
   const query=db.prepare(`SELECT r.seq_start,r.row FROM timeline_scopes s JOIN timeline_rows r ON r.scope_id=s.id
     WHERE s.agent_id=? AND s.subagent_id IS NULL AND r.retired_by IS NULL
       AND r.item_type='user_message' AND r.seq_start>=s.active_segment_start_seq
       AND r.client_message_id IS NOT NULL AND instr(r.row,'upload_')>0
       ${seq===undefined?"":"AND r.seq_start=?"}
     ORDER BY r.seq_start DESC LIMIT 128`);
   const groups:HistoryGroup[]=[];
   for(const r of query.iterate(agent,...(seq===undefined?[]:[seq]))){
     const group=receipts(r.row,r.seq_start);
     if(group)groups.push(group);
   }
   return groups;
 }catch{return []}finally{db?.close()}
}
