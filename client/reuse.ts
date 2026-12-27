import {z} from "zod";
import {emptyPlan,plan,type Plan} from "../shared/plan";
export const flowKey="folio.workflow.v1.",skillKey="folio.instruction.v1.";
const title=z.string().trim().min(1).max(120);
export const workflow=z.object({id:z.string().uuid(),title,note:z.string().max(1500),steps:z.array(z.string().trim().min(1).max(180)).max(40)});
export type Flow=z.infer<typeof workflow>;
export function fromTask(p:Plan):Flow{
 return {id:crypto.randomUUID(),title:p.title,note:p.note,steps:p.steps.map(s=>s.title)};
}
const variable=/\{\{([^{}\r\n]{1,48})\}\}/g;
export function parameters(flow:Flow){
 return Array.from(new Set([flow.title,flow.note,...flow.steps].flatMap(t=>Array.from(t.matchAll(variable),m=>m[1].trim()))));
}
export function instantiate(f:Flow,values:Map<string,string>){
 const fill=(s:string)=>s.replace(variable,(_,key:string)=>{
  const v=values.get(key.trim())?.trim();
  if(!v)throw Error("Missing parameter");
  return v;
 });
 return plan.parse({...emptyPlan(),title:fill(f.title),note:fill(f.note),steps:f.steps.map(s=>({title:fill(s),done:false}))});
}
export const instruction=z.object({id:z.string().uuid(),title,body:z.string().trim().min(1).max(10000),enabled:z.boolean()});
export type Instruction=z.infer<typeof instruction>;
export function parseSkill(raw:string){
 const text=raw.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();
 if(text.includes("\0")||text.includes("\uFFFD"))throw Error("Invalid file");
 const block=/^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
 if(text.startsWith("---")&&!block)throw Error("Invalid front matter");
 const body=text.slice(block?.[0].length??0).trim();
 const name=block?.[1].match(/^name:[ \t]*(.+)$/m)?.[1].trim().replace(/^['"]|['"]$/g,"")||body.match(/^#\s+(.+)$/m)?.[1];
 return instruction.parse({id:crypto.randomUUID(),title:name,body,enabled:true});
}
export function records<T extends {id:string;title:string}>(meta:Readonly<Record<string,unknown>>,prefix:string,schema:z.ZodType<T>){
 return Object.entries(meta).flatMap(([key,value])=>{
   if(!key.startsWith(prefix))return [];
   const x=schema.safeParse(value);
   return x.success&&key===prefix+x.data.id?[x.data]:[];
 }).sort((a,b)=>a.title.localeCompare(b.title));
}
