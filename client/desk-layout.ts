import {isDocumentPanel} from "./reader-target";
import type {PluginWorkspaceLayoutState} from "@getpaseo/plugin/client";
export function documents(s:PluginWorkspaceLayoutState){
 return s.tabs.flatMap(t=>{
  if(!isDocumentPanel(t.panelId)||typeof t.params.path!=="string"||!s.panes.some(p=>p.kind==="main"&&p.id===t.paneId))return [];
  const path=t.params.path.replaceAll("\\","/");
  return [{...t,path,name:path.split("/").pop()||t.title}];
 });
}
export function paneInfo(state:PluginWorkspaceLayoutState,id:string){
 const all=documents(state),current=all.find(t=>t.id===id);
 const pane=state.panes.find(p=>p.id===current?.paneId && p.activeTabId===id);
 const onlyFiles=!!pane&&pane.tabIds.every(k=>all.some(t=>t.id===k));
 const peers=state.panes.filter(p=>p.kind==="main"&&p!==pane);
 const chat=!!pane&&peers.length===1&&state.tabs.some(t=>t.id===peers[0].activeTabId&&typeof t.params.agentId==="string");
 return {all,current,pane,onlyFiles,chat};
}
