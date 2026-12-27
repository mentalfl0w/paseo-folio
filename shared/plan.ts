import {z} from "zod";
import {readablePath} from "./work-read";
const version=z.string().regex(/^[a-f0-9]{64}$/);
export const material=z.object({path:readablePath,version,ordinal:z.number().int().positive().max(500).optional(),section:z.number().int().min(0).max(9999).optional()});
export type Material=z.infer<typeof material>;
export const plan=z.object({
 id:z.string().uuid(),title:z.string().max(120),note:z.string().max(1500),
 steps:z.array(z.object({title:z.string().min(1).max(180),done:z.boolean()})).max(40),
 materials:z.array(material).max(8),agents:z.array(z.string().min(1).max(256)).max(12),
 state:z.enum(["in_progress","on_hold","done"]),updated:z.number().int().nonnegative()
}).refine(t=>new Set(t.materials.map(m=>m.path)).size===t.materials.length);
export type Plan=z.infer<typeof plan>;
export const field=(id:string)=>"folio.plan."+id;
export function plans(meta:Readonly<Record<string,unknown>>){
 return Object.entries(meta).flatMap(([k,value])=>{
  if(!k.startsWith("folio.plan."))return [];
  const r=plan.safeParse(value);
  return r.success&&field(r.data.id)===k&&r.data.title.trim()?[r.data]:[];
 }).sort((a,b)=>Number(a.state==="done")-Number(b.state==="done")||b.updated-a.updated);
}
// Adapted from paseo-plugin-tasks project-selection, see notices/task-selection.
export function selectedPlan(saved:string|null,rows:Plan[]){
 return rows.find(p=>p.id===saved);
}
export function emptyPlan():Plan{
 return {id:crypto.randomUUID(),title:"",note:"",state:"in_progress",steps:[],materials:[],agents:[],updated:0};
}
export function scopeKey(host:string,id:string,directory:string){
 return "folio.planDraft.1."+JSON.stringify([host,id,directory]);
}
export function readLocal(key:string){
 try{return plan.safeParse(JSON.parse(localStorage.getItem(key)??"null")).data}catch{return undefined}
}
export function resumeText(p:Plan,en:boolean){
 const step=p.steps.find(s=>!s.done);
 if(p.state==="done"||p.steps.length&&!step)return "";
 return [p.title,step?(en?"Next step: ":"下一步：")+step.title:"",p.note,
 en?"Work only on this step. Keep the original files and save changes as a new copy.":"只处理本次指定的内容，保留原件，修改结果另存为副本。"].filter(Boolean).join("\n");
}
