import type {PluginClientContext} from "@getpaseo/plugin/client";
import type {ToolCallTimelineItem} from "@getpaseo/protocol/agent-types";
import {subscribeDisplay,isSimple} from "./display";
import {officePath} from "../shared/reply-files";

// Providers sometimes report a completed tool call even when the text
// describes an error. Only fold an identifiable Folio success receipt.
function canFold(item:ToolCallTimelineItem){
  if(item.type!=="tool_call"||item.status!=="completed"||item.error!==null||
    item.agentMessage||item.mcp?.server!=="paseo"||item.detail.type!=="plain_text"||
    item.metadata?.isError||item.metadata?.error||item.metadata?.permission)return;
  const tool=item.mcp.tool;
  if(!["folio_read","folio_search","folio_office"].includes(tool))return;
  const raw=item.detail.text;
  if(!raw||raw.length>131072)return;
  try{
    const result=JSON.parse(tool==="folio_office"?raw.split("\n",1)[0]:raw);
    if(!result||result.isError||result.error)return;
    if(tool==="folio_search"){
      if(!Array.isArray(result.hits)||typeof result.partial!=="boolean"||
        !Number.isSafeInteger(result.skipped)||!Number.isSafeInteger(result.checked))return;
      return !result.partial&&result.skipped===0;
    }
    if(typeof result.path!=="string"||officePath(result.path)!==result.path)return;
    if(tool==="folio_read"&&Array.isArray(result.items)&&typeof result.partial==="boolean"&&
      typeof result.version==="string"&&/^[a-f0-9]{64}$/.test(result.version)){
      return !result.partial&&result.nextOffset===null;
    }
    if(tool==="folio_office"&&typeof result.sha256==="string"&&/^[a-f0-9]{64}$/.test(result.sha256)&&
      Number.isSafeInteger(result.size)&&typeof result.replayed==="boolean"&&typeof result.collected==="boolean"){
      return result.collected;
    }
  }catch{ /* Unknown provider format stays with the host. */ }
}

// A custom renderer alone leaves the native turn summary in place. Temporarily
// omit only successful Folio events from projection in simple office mode.
// Unregistering the transformer restores all original rows, including history.
export function addToolActivity(client:PluginClientContext){
  let remove:ReturnType<PluginClientContext["addTimelineTransformer"]>|undefined;
  const active=()=>isSimple()&&client.sidebarView.isActive("office");
  const sync=()=>{
    if(!active()){
      remove?.();remove=undefined;
      return;
    }
    if(remove)return;
    remove=client.addTimelineTransformer({
      id:"folio-tool-activity",query:{itemType:"tool_call"},transform({item,phase}){
        if(phase==="complete"&&active()&&canFold(item))return {items:[]};
      },
    });
  };
  const stop=client.sidebarView.subscribe(sync);
  const unsubscribe=subscribeDisplay(sync);
  sync();
  return ()=>{unsubscribe();stop();remove?.();};
}
