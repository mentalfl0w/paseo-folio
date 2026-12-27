import {locations} from "./locations";
import {missingFormats,previous} from "../shared/continuation";
import type { AgentToolContext, AgentToolResult } from "@getpaseo/plugin/server";
import { runKey, type WorkRun, type WorkStep } from "../shared/work-run";
import { officeRequestText } from "../shared/office-instruction";
import { officePath } from "../shared/reply-files";
type Ctx=Pick<AgentToolContext,"agent"|"paseo"|"signal">;
type State={run:WorkRun;next:number;pending:Promise<unknown>;reads:Set<string>};
const states=new Map<string,State>();
export async function currentRequest({agent,paseo}:Ctx){
  try{
    const page=await paseo.agents.ref(agent.id).timeline.refetch({direction:"tail",limit:1,wholeTurns:true,projection:"projected"});
    if(page.error||page.gap||page.staleCursor||page.agentId!==agent.id)return;
    const entries=page.entries.filter(e=>e.seqStart>=(page.activeSegmentStartSeq??0)&&!page.retirements?.some(r=>e.seqEnd>=r.retireFromSeq&&e.seqStart<r.seq)).sort((a,b)=>b.seqStart-a.seqStart);
    for(const e of entries){
      if(e.item.type==="provider_switch")return;
      if(e.item.type==="user_message")return {turn:e.seqStart,text:officeRequestText(e.item.text??"")};
    }
  }catch{}
}
function key(ctx:Ctx){return JSON.stringify([ctx.agent.workspaceId,ctx.agent.id])}
function publish(ctx:Ctx,state:State){
  const snapshot=JSON.parse(JSON.stringify(state.run)) as WorkRun;
  // Serialize writes; the next turn cannot be overwritten by late completion.
  state.pending=state.pending.catch(()=>{}).then(async()=>{
    if(states.get(key(ctx))!==state)return;
    await ctx.paseo.workspaces.ref(ctx.agent.workspaceId!).setMetadata({[runKey(ctx.agent.id)]:snapshot});
  }).catch(()=>{});
  return state.pending;
}
export async function track(ctx:Ctx,kind:WorkStep["kind"],target:string,execute:()=>Promise<AgentToolResult>){
  const req=await currentRequest(ctx);
  if(!req||!ctx.agent.workspaceId)return execute();
  const k=key(ctx);
  let state=states.get(k);
  if(!state||state.run.turn!==req.turn){
    if(state&&state.run.turn>req.turn)return execute();
    state={run:{turn:req.turn,steps:[],omitted:0},next:0,pending:state?.pending??Promise.resolve(),reads:new Set()};
    states.set(k,state);
    if(states.size>128)states.delete(states.keys().next().value!);
  }
  const step:WorkStep={id:++state.next,kind,target:target.slice(0,512),state:"running"};
  if(state.run.steps.length===32){state.run.steps.shift();state.run.omitted++}
  state.run.steps.push(step);
  await publish(ctx,state);
  let result:AgentToolResult;
  try{result=await execute()}catch(e){result={isError:true,text:e instanceof Error?e.message.slice(0,250):"工具执行失败"}}
  step.state=result.isError?"failed":"done";
  const details=result.structuredContent as {replayed?:boolean;conflict?:boolean}|undefined;
  if(details?.replayed&&!result.isError)step.note="replayed";
  if(details?.conflict&&result.isError)step.note="conflict";
  if(!result.isError&&kind==="read"&&state.reads.size<24)state.reads.add(target);
  if(!result.isError&&kind!=="search"&&process.env.PASEO_HOME&&ctx.agent.cwd){
    await locations(process.env.PASEO_HOME,ctx.agent.workspaceId,ctx.agent.cwd,[target]).catch(()=>{});
  }
  const done=state.run.steps.filter(s=>s.kind==="write"&&s.state==="done").map(s=>s.target);
  if(done.length)state.run.remaining=missingFormats(req.text,[...done,...(previous(req.text)?.saved.map(([,p])=>p)??[])]);
  await publish(ctx,state);
  return result;
}
export function requestSources(ctx:Ctx,req:{turn:number;text:string},parent?:string){
  const inputs=new Set<string>();
  for(const m of req.text.matchAll(/["“]([^"”\n]+)["”]/g)){
    const p=officePath(m[1]);if(p)inputs.add(p);
  }
  const state=states.get(key(ctx));
  if(state?.run.turn===req.turn)for(const p of state.reads)inputs.add(p);
  if(parent){inputs.delete(parent);return {turn:req.turn,inputs:[parent,...inputs].slice(0,24),parent}}
  return {turn:req.turn,inputs:[...inputs].slice(0,24),parent:null};
}
