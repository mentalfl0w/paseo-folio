import {tr} from "./lang";
import {isDocumentPanel,documentTarget} from "./reader-target";
import {uiSize} from "./visual";
import React,{useEffect,useState} from "react";
import {Pressable,Text,View} from "react-native";
import {useWorkspaceLayout,useWorkspace,useAgent,useRpc,type PluginScreenProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {officePath} from "../shared/reply-files";
import {catalogRpc} from "../shared/catalog";
import {locate} from "./locations";
import {palette} from "./visual";
type Scene={workspace:string;agent:string;path:string;split:boolean};
const key=(host:string)=>"folio.scene.v1."+host;
function load(host:string):Scene|undefined{
 try{
  const s=JSON.parse(localStorage.getItem(key(host))??"null");
  if(s&&typeof s.workspace==="string"&&typeof s.agent==="string"&&typeof s.path==="string"&&officePath(s.path)===s.path&&typeof s.split==="boolean")return s;
 }catch{}
}
// Observe only an office conversation and the active file pane on this client.
export function useScene(host:string,workspace:string,agent:string,enabled:boolean){
 const layout=useWorkspaceLayout(workspace);
 const w=useWorkspace(workspace);
 const dir=w?.hostId===host?w.directory:undefined;
 useEffect(()=>{
  if(!enabled||!dir)return;
  const save=()=>{
   const s=layout.get(),tabs=s.tabs.filter(t=>s.panes.some(p=>p.kind==="main"&&p.activeTabId===t.id));
   const chat=tabs.find(t=>t.params.agentId===agent);
   if(!chat)return;
   const file=tabs.find(t=>isDocumentPanel(t.panelId)&&typeof t.params.path==="string");
   if(!file)return;
   const abs=String(file.params.path).replaceAll("\\","/"),root=dir.replaceAll("\\","/").replace(/\/$/,"")+"/";
   const path=abs.startsWith(root)?abs.slice(root.length):abs;
   if(officePath(path)!==path)return;
   try{localStorage.setItem(key(host),JSON.stringify({workspace,agent,path,split:file.paneId!==chat.paneId}))}catch{}
  };
  save();return layout.subscribe(save);
 },[layout,host,workspace,agent,enabled,dir]);
}
type Props=Pick<PluginScreenProps,"host"|"theme"|"navigation">;
export function ContinueScene(props:Props&{folder?:string}){
 const scene=load(props.host.id);
 return scene&&(!props.folder||props.folder===scene.workspace)?<Resume {...props} scene={scene}/>:null;
}
function Resume({host,theme,navigation,scene}:Props&{scene:Scene}){
 const {workspace,agent,path}=scene;
 const w=useWorkspace(workspace),a=useAgent(agent),layout=useWorkspaceLayout(workspace),list=useRpc(catalogRpc);
 const [error,fail]=useState(false),[busy,wait]=useState(false);
 if(!navigation||!w||w.hostId!==host.id||a?.workspaceId!==workspace||a.hostId!==host.id||a.status==="closed")return null;
 const c=theme.colors,v=palette(c);
 return <Pressable accessibilityRole="button" accessibilityLabel={tr("继续上次工作","Resume work")} disabled={busy}
  style={{borderRadius:12,backgroundColor:v.soft,marginBottom:16,padding:13,gap:10,flexDirection:"row",alignItems:"center"}}
  onPress={async()=>{
   wait(true);
   try{
    const data=await list({workspace}),target=locate(data,path);
    if(!data.paths.includes(target))throw Error();
    const state=layout.get(),chat=state.tabs.find(t=>t.params.agentId===agent);
    if(chat)layout.focus(chat.id);else navigation.openAgent({agentId:agent,serverId:host.id});
    const panes=layout.get().panes.filter(p=>p.kind==="main");
    const other=panes.find(p=>p.id!==chat?.paneId);
    layout.open(documentTarget(target),{placement:other&&chat?{type:"pane",paneId:other.id}:chat?.paneId&&scene.split?{type:"split",paneId:chat.paneId,side:"right",size:.61}:{type:"beside"}});
    navigation.openWorkspace({workspaceId:workspace,serverId:host.id});
   }catch{fail(true)}finally{wait(false)}
  }}>
  <Icon name="BookOpen" size={18} color={v.emphasis}/>
  <View style={{flex:1,gap:4}}>
   <Text numberOfLines={1} style={{fontSize:uiSize(theme,14),fontWeight:"600",color:v.ink}}>{path.split("/").pop()}</Text>
   <Text numberOfLines={1} style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{error?tr("暂时无法恢复，请检查资料库。","Check Library to resume."):a.title}</Text>
  </View>
  <Text style={{fontSize:uiSize(theme,14),color:v.emphasis,fontWeight:"500"}}>{busy?tr("正在打开…","Opening…"):tr("继续上次工作","Resume work")}</Text>
  <Icon name="ArrowRight" size={15} color={v.emphasis}/>
 </Pressable>
}
