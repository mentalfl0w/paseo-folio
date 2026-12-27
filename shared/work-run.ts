export const runKey=(agent:string)=>"folio.run."+encodeURIComponent(agent);
export type WorkStep={id:number;kind:"search"|"read"|"write";target:string;state:"running"|"done"|"failed";note?:"replayed"|"conflict"};
export type WorkRun={remaining?:string[];turn:number;steps:WorkStep[];omitted:number};
export function parseRun(raw:unknown):WorkRun|undefined{
  if(!raw||typeof raw!=="object")return;
  const v=raw as WorkRun;
  if(!Number.isSafeInteger(v.turn)||!Number.isSafeInteger(v.omitted)||v.omitted<0||!Array.isArray(v.steps)||v.steps.length>32)return;
  if(v.remaining!==undefined&&(!Array.isArray(v.remaining)||v.remaining.length>3||v.remaining.some(x=>!["Word","Excel","PowerPoint"].includes(x))))return;
 if(v.steps.some(s=>!s||!Number.isSafeInteger(s.id)||!["search","read","write"].includes(s.kind)||typeof s.target!=="string"||s.target.length>512||!["running","done","failed"].includes(s.state)||(s.note!==undefined&&!["replayed","conflict"].includes(s.note))))return;
  return v;
}
