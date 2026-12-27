import {tr} from "./lang";
import {uiSize} from "./visual";
import React from "react";
import {View,Text,Pressable} from "react-native";
import {useAgent,type PluginScreenProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {VersionPanel} from "./version-panel";
import {revisionChains} from "../shared/lineage";
import type {Listing} from "../shared/catalog";
import {connections} from "./connections";
import {records} from "./results";
import {locate} from "./locations";
import {palette} from "./visual";
type Nav=Pick<PluginScreenProps,"host"|"theme"|"navigation"> & {workspace:string};
function Conversation({id,host,theme,workspace,navigation}:Nav&{id:string}){
 const agent=useAgent(id);
 if(!agent||agent.hostId!==host.id||agent.workspaceId!==workspace)return null;
 return <Pressable accessibilityRole="button" accessibilityLabel={tr("回到相关对话","Return to related chat")} onPress={()=>navigation?.openAgent({agentId:id,serverId:host.id})}
   style={{flexDirection:"row",alignItems:"center",gap:8,paddingVertical:7}}>
  <Icon name="MessageSquare" size={15} color={theme.colors.foregroundMuted}/>
  <Text numberOfLines={1} style={{flex:1,fontSize:uiSize(theme,14),color:theme.colors.foreground}}>{agent.title||tr("相关对话","Related chats")}</Text>
  <Text style={{fontSize:uiSize(theme,13),color:palette(theme.colors).emphasis}}>{tr("回到对话","Back to chat")}</Text>
 </Pressable>;
}
type Props=Nav & {path:string;data:Listing;meta:Readonly<Record<string,unknown>>;open:(p:string)=>void;queued:boolean;toggle?:()=>void};
export function Related(props:Props){
 const {path,data,meta,theme,workspace,open,queued,toggle}=props;
 const c=theme.colors,v=palette(c);
 const refs=connections(path,records(meta),meta,data);
 const chain=revisionChains(meta).find(g=>locate(data,g[g.length-1].path)===path);
 return <View style={{backgroundColor:v.canvas,padding:16,gap:9,marginHorizontal:14,borderRadius:12,marginBottom:12}}>
  <View style={{flexDirection:"row",alignItems:"center",gap:8,flexWrap:"wrap"}}>
   <Text style={{color:v.ink,fontSize:uiSize(theme,14),fontWeight:"600",flexGrow:1}}>{tr("资料关联","Related files")}</Text>
   {toggle&&<Pressable accessibilityRole="button" onPress={toggle} style={{backgroundColor:v.soft,padding:9,borderRadius:8}}>
    <Text style={{color:v.emphasis,fontSize:uiSize(theme,13)}}>{queued?tr("移出待处理","Remove from inbox"):tr("稍后审阅","Review later")}</Text>
   </Pressable>}
  </View>
  {refs.agents.map(id=><Conversation {...props} id={id} key={id}/>)}
  {[refs.inputs,refs.outputs].map((items,i)=>items.length?<View key={i} style={{gap:7,flexDirection:"row",alignItems:"center",flexWrap:"wrap"}}>
   <Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{i?tr("生成成果","Outputs"):tr("参考资料","References")}</Text>
   {items.map(p=><Pressable key={p} accessibilityRole="button" accessibilityLabel={tr("打开关联 ","Open related ")+p} onPress={()=>open(p)}
    style={{backgroundColor:c.surface0,borderRadius:8,padding:9,maxWidth:"100%"}}>
    <Text numberOfLines={2} style={{fontSize:uiSize(theme,13),color:v.emphasis}}>{p}</Text>
   </Pressable>)}
  </View>:null)}
  {!refs.agents.length&&!refs.inputs.length&&!refs.outputs.length&&<Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tr("还没有相关的对话或成果。","No related chats or outputs yet.")}</Text>}
  {chain&&<VersionPanel {...{theme,workspace,open}} chain={chain.map(r=>({...r,path:locate(data,r.path)}))} compact/>}
 </View>
}
