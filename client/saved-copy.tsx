import {tr} from "./lang";
import {documentTarget} from "./reader-target";
import {uiSize} from "./visual";
import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import {useWorkspaceLayout,useAgents,useAgent,type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {palette} from "./visual";
import {stageIfEmpty} from "./tasks";
import {officePath} from "../shared/reply-files";
export type SavedCopy={path:string;size:number;sha256:string;collected?:boolean};
type Props=Pick<PluginFilePanelProps,"theme"|"host"|"workspaceId"|"navigation">&{saved:SavedCopy;exit:()=>void};
export function SavedCopyActions({theme,host,workspaceId,navigation,saved,exit}:Props){
 const c=theme.colors,v=palette(c),layout=useWorkspaceLayout(workspaceId);
 const agents=useAgents({where:a=>a.hostId===host.id&&a.workspaceId===workspaceId&&!a.background&&a.status!=="closed",orderBy:["lastActivityAt","desc"]});
 const [choose,setChoose]=useState(false),[notice,setNotice]=useState("");
 const valid=officePath(saved.path)===saved.path;
 const btn=(text:React.ReactNode,action:()=>void,primary=false)=><Pressable accessibilityRole="button" onPress={action} style={{paddingHorizontal:11,paddingVertical:8,backgroundColor:primary?v.accent:"transparent",borderRadius:6}}><Text style={{color:primary?v.onAccent:c.foreground,fontSize:uiSize(theme,13),fontWeight:primary?"600":"400"}}>{text}</Text></Pressable>;
 return <View style={{gap:8}}>
  <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:8}}>
   <Text selectable style={{fontSize:uiSize(theme,14),fontWeight:"600",color:v.ink,width:"100%"}}>{tr("已另存：","Saved as")}{saved.path}</Text>
   {valid&&btn(tr("打开副本","Open copy"),()=>{try{layout.open(documentTarget(saved.path),{placement:{type:"focused"}});}catch{setNotice(tr("无法打开，请从文件列表打开副本。","Open the copy from the file list."))}},true)}
   {valid&&navigation&&btn(choose?tr("取消交接","Cancel handoff"):tr("交给助手","Send to agent"),()=>{setChoose(!choose);setNotice("")})}
   {btn(tr("返回原文件","Back to original"),exit)}
  </View>
  <Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{tr("原件保持不变 ·","Original unchanged ·")}{saved.collected===true?tr("已加入成果","Tracked"):saved.collected===false?tr("文件已保存，成果登记失败，可从文件列表打开","Saved but tracking failed. Open in file list."):tr("已保存副本","Copy saved")}。</Text>
  {choose&&<View style={{gap:6}}>
   <Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{agents.length?tr("选择接收对话，插入后可补充要求，确认再发送。","Choose a chat. Add instructions and review before sending."):tr("此工作区暂无可用对话，请从工作台交接副本。","No chats here. Hand off the copy from the workspace.")}</Text>
   <View style={{flexDirection:"row",gap:6,flexWrap:"wrap"}}>{agents.map(a=><React.Fragment key={a.id}>{btn(<AgentLabel id={a.id}/>,()=>{
     if(!stageIfEmpty(host.id,workspaceId,{target:a.id,name:saved.path.split("/").pop()||tr("继续修改副本","Continue editing copy"),text:tr("请继续修改工作区文件 ","Continue editing workspace file ")+JSON.stringify(saved.path)+tr("，保留该副本并另存为新文件。修改要求：",". Keep this copy and save a new file. Changes:")})){setNotice(tr("已有待插入任务，请先处理该任务。","Finish inserting the pending task first."));return;}
     navigation?.openAgent({agentId:a.id,serverId:host.id});setChoose(false);
    })}</React.Fragment>)}</View>
  </View>}
  {!!notice&&<Text style={{fontSize:uiSize(theme,12),color:"#a35c35"}}>{notice}</Text>}
 </View>;
}

function AgentLabel({id}:{id:string}){const a=useAgent(id);return <Text>{a?.title||tr("对话","Chats")}</Text>;}
