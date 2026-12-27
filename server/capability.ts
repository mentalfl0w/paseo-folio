import {withGuide} from "./session-guide";
import type { PluginServerContext, PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { officeToolNames, sessionCapabilityRpc, type SessionCapability } from "../shared/capability";
function visibleName(s:string){return s.length>0&&s.length<=128&&!/[\x00-\x1f\x7f]/.test(s)}
const names=(v:string[])=>[...new Set(v.filter(visibleName))].slice(0,40);
const officeName=(s:string)=>officeToolNames.includes(s as typeof officeToolNames[number]);
type State={workspace:string;cwd:string;provider:string;prior:Set<string>;snapshot?:SessionCapability};
export function capabilityObserver(server:PluginServerContext){
  const states=new Map<string,State>();
  // Capture the tool list before Folio adds anything. The end hook runs after
  // Folio's registration hooks; it is not a promise that later plugins or the
  // provider successfully loaded every announced tool.
  const before=server.addHook("agent.open.before",async({request})=>{
    if(!request.workspaceId||request.background||request.purpose!=="interactive")return;
    states.set(request.agentId,{workspace:request.workspaceId,cwd:request.cwd,provider:request.provider,prior:new Set(request.tools.map(t=>t.name))});
    if(states.size>128)states.delete(states.keys().next().value!);
  });
  server.handle(sessionCapabilityRpc,async({workspace,agent},{paseo})=>{
    const state=states.get(agent);
    if(!state||state.workspace!==workspace)return {snapshot:null};
    const a=(await paseo.agents.ref(agent).refresh())?.agent;
    const w=await paseo.workspaces.ref(workspace).refresh();
    if(!a||a.background||a.workspaceId!==workspace||a.cwd!==state.cwd||w?.workspaceDirectory!==a.cwd||a.provider!==state.provider)return {snapshot:null};
    return {snapshot:state.snapshot??null};
  });
  function finish(){
    return server.addHook("agent.open.before",async({request})=>{
      const state=states.get(request.agentId);
      if(request.purpose!=="interactive"||request.background||!state||state.workspace!==request.workspaceId||state.provider!==request.provider)return;
      const registered=new Set(request.tools.map(t=>t.name));
      // Never retain MCP server URL, headers, env, arguments or plugin config.
      state.snapshot={
        provider:request.provider,
        observedAt:Date.now(),reason:request.reason,
        route:request.metadata["folio.office"]===true?(request.metadata["folio.route"]==="external"?"external":"builtin"):"off",
        toolTransport:request.capabilities.tools,mcpTransport:request.capabilities.mcpServers,
        registered:officeToolNames.filter(n=>registered.has(n)&&!state.prior.has(n)),
        blocked:officeToolNames.filter(n=>request.capabilities.disabledTools.includes(n)||!request.capabilities.tools),
        occupied:officeToolNames.filter(n=>state.prior.has(n)),
        otherTools:names([...registered].filter(n=>!officeName(n))),
        mcpServers:names(Object.keys(request.mcpServers??{}).filter(n=>n!=="paseo"))
      };
      const {registered:owned,blocked}=state.snapshot;
      return withGuide(request,owned.filter(n=>!blocked.includes(n)));
    });
  }
  function close(){before();states.clear()}
  return {finish,close};
}
