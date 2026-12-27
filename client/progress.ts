import {tr} from "./lang";
import type {WorkRun} from "../shared/work-run";
export function progress(run: WorkRun | undefined, turn:number|undefined, permission:boolean) {
  if(permission)return {title:tr("等待你的确认","Awaiting your confirmation"),hint:tr("请查看对话中的请求","Check the request in chat")};
  if(!run||run.turn!==turn)return {title:tr("助手正在处理","Agent working"),hint:""};
  const active=run.steps.find(s=>s.state==="running");
  if(active)return {title:({read:tr("正在阅读","Reading"),search:tr("正在查找资料","Searching files"),write:tr("正在保存文件","Saving files")})[active.kind],hint:active.target};
  const files=new Set(run.steps.filter(s=>s.state==="done"&&s.kind==="read").map(s=>s.target));
  const saved=run.steps.filter(s=>s.kind==="write"&&s.state==="done").at(-1);
  if(saved)return {title:tr("正在整理回复","Preparing reply"),hint:(saved.note==="replayed"?tr("已复用 ","Reused "):tr("已保存 ","Saved "))+saved.target};
  return {title:tr("正在生成回复","Generating reply"),hint:files.size?tr("已读取 ","Read ")+files.size+tr(" 份资料"," files"):""};
}

// Counts reflect verified events in this turn, never a guessed completion percentage.
export function receipts(run?:WorkRun){
  const done=run?.steps.filter(s=>s.state==="done")??[];
  const writes=new Set(done.filter(s=>s.kind==="write").map(s=>s.target));
  const saved=new Set(done.filter(s=>s.kind==="write"&&s.note!=="replayed").map(s=>s.target));
  const sources=new Set(done.filter(s=>s.kind==="read"&&!writes.has(s.target)).map(s=>s.target));
  const searches=done.filter(s=>s.kind==="search").length;
  const labels=[
    searches && tr(`查找 ${searches} 次`,`Searches: ${searches}`),
    sources.size && tr(`已读 ${sources.size} 份资料`,`Files read: ${sources.size}`),
    saved.size && tr(`已保存 ${saved.size} 份文件`,`Files saved: ${saved.size}`),
    writes.size>saved.size && tr(`已复用 ${writes.size-saved.size} 份文件`,`Files reused: ${writes.size-saved.size}`),
  ].filter(Boolean);
  return {done,summary:labels.length?(run?.omitted?tr("近期记录 · ","Recent activity · "):"")+labels.join("  ·  "):""};
}
