import {officeRequestText} from "../shared/office-instruction";
import {taskMessage} from "./task-message";

type Entry={seqStart:number;seqEnd:number;item:{type:string;text?:string;attachments?:unknown}};
export function answer(entries:readonly Entry[],start=0,retired:readonly {retireFromSeq:number;seq:number}[]=[]){
  const rows=entries.filter(e=>e.seqStart>=start&&!retired.some(r=>e.seqEnd>=r.retireFromSeq&&e.seqStart<r.seq))
    .sort((a,b)=>a.seqStart-b.seqStart);
  let question="",seq=-1,parts:string[]=[],attached=false,regenerated=false;
  for(const {item,seqStart} of rows){
    if(item.type==="provider_switch"||item.type==="user_message"){
      seq=seqStart;
      const text=item.type==="user_message"?officeRequestText(item.text??""):"";
      regenerated=text===retryText||text===retryEnglish;
      if(!regenerated){
        question=taskMessage(text)?.text??text;
        attached=Array.isArray(item.attachments)&&item.attachments.length>0;
      }
      parts=[];
    }else if(item.type==="assistant_message"&&item.text)parts.push(item.text);
  }
  const body=parts.join("\n\n").trim();
  if(seq<0||!body)return;
  return {seq,question,body,attached,regenerated};
}
export const retryEnglish="Regenerate your last reply using text only. Do not call tools.";
export const retryText="请重新生成刚才的回答，只回复文字，不调用工具。";
