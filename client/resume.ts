import {tr} from "./lang";
import {taskMessage} from "./task-message";
import type {WorkRun} from "../shared/work-run";

export function resumeTask(text:string,turn:number,run:WorkRun|undefined){
 const task=taskMessage(text);
 if(!task||run?.turn!==turn||!run.steps.some(s=>s.kind==="read"&&s.state==="done"))return;
 const read=task.paths.filter(path=>run.steps.some(s=>s.kind==="read"&&s.target===path&&s.state==="done"));
 if(!read.length||run.steps.some(s=>s.state==="running"||s.kind==="write"&&s.state==="done"))return;
 const prefix=tr("继续上次任务，先核对现有成果，避免重复生成。\n","Resume the last task. Check existing outputs before creating more.\n");
 return {read,prompt:text.startsWith(prefix)?text:prefix+text};
}
