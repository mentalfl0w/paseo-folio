import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
const id=z.string().regex(/^[a-f0-9-]{8,40}$/i);
export const scheduleForm=z.object({
 title:z.string().trim().min(1).max(100).regex(/^[^\x00-\x1f]+$/),
 prompt:z.string().trim().min(1).max(4000).refine(t=>!t.includes("\0")),
 provider:z.string().regex(/^[a-zA-Z0-9_][\w.-]{0,99}$/),
 model:z.string().min(1).max(256).regex(/^[^\s\x00-\x1f]+$/),
 time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
 zone:z.string().min(1).max(80).refine(zone=>{try{new Intl.DateTimeFormat("en",{timeZone:zone});return true}catch{return false}}),
 days:z.enum(["daily","weekdays","weekly"]),weekday:z.number().int().min(0).max(6),
 limit:z.number().int().min(1).max(365),english:z.boolean()
});
export type ScheduleForm=z.infer<typeof scheduleForm>;
export function cadence(f:ScheduleForm){
 const [h,m]=f.time.split(":").map(Number);
 return [m,h,"*","*",f.days==="daily"?"*":f.days==="weekly"?f.weekday:"1-5"].join(" ");
}
const row=z.object({id,name:z.string(),status:z.string(),nextRunAt:z.string().nullable(),cadence:z.string(),target:z.string()});
export const detail=z.object({prompt:z.string(),maxRuns:z.number().nullable(),runs:z.array(z.object({
 status:z.string(),startedAt:z.string(),agentId:z.string().nullable().optional()
}))});
export const scheduleRpc=defineRpc({name:"folio.schedule",
 input:z.object({workspace:z.string().min(1),directory:z.string().min(1),action:z.discriminatedUnion("kind",[
  z.object({kind:z.literal("create"),form:scheduleForm}),
  z.object({kind:z.literal("list")}),
  z.object({kind:z.enum(["inspect","pause","resume","run-once","delete"]),id})
 ])}),
 output:z.object({rows:z.array(row),detail:detail.optional(),status:z.enum(["ok","unavailable","changed","uncertain","busy"])})
});
export type Action=z.infer<typeof scheduleRpc.input>["action"];
export type ScheduleResult=z.infer<typeof scheduleRpc.output>;
export function readableCadence(raw:string,en:boolean){
 const m=/^cron:(\d+) (\d+) \* \* (\*|1-5|[0-6])(?: (\(.+\)))?$/.exec(raw);
 if(!m)return raw;
 const days=m[3]==="*"?(en?"Daily":"每天"):m[3]==="1-5"?(en?"Mon–Fri":"周一至周五"):
 (en?"Every "+["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][Number(m[3])]:"每周"+"日一二三四五六"[Number(m[3])]);
 return days+" "+m[2].padStart(2,"0")+":"+m[1].padStart(2,"0")+" "+(m[4]??"");
}
