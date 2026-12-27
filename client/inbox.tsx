import {tr} from "./lang";
import {documentTarget} from "./reader-target";
import {uiSize,leading} from "./visual";
import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import {useAgent,useWorkspaces,useWorkspace,useAgents,usePaseo,useWorkspaceLayout,type PluginScreenProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {parseRun,runKey} from "../shared/work-run";
import {reviewList,reviewKey} from "./connections";
import {anchorKey,mapShelf} from "./locations";
import {useCatalog} from "./use-catalog";
import {palette} from "./visual";
import {FileMark} from "./file-mark";
import {Related} from "./related";

type Props=Pick<PluginScreenProps,"theme"|"host"|"navigation">&{term:string;folder?:string};
type Group=Props&{id:string};
function PendingSpace(props:Group){
 const {id,host,term,theme,navigation}=props;
 const w=useWorkspace(id),api=usePaseo(),layout=useWorkspaceLayout(id);
 const meta=w?.metadata??{},files=reviewList(meta);
 const {data}=useCatalog(id,files.length&&w?.hostId===host.id?w.directory:null);
 const resolve=mapShelf(meta[anchorKey],data);
 const c=theme.colors,v=palette(c);
 const agents=useAgents({where:a=>a.hostId===host.id&&a.workspaceId===id&&!a.background&&a.status!=="closed"&&
  (a.attentionReason==="permission"||a.status==="error"||a.status==="idle"&&!!parseRun(meta[runKey(a.id)])?.remaining?.length)&&
  (a.title??"").toLocaleLowerCase().includes(term),orderBy:["lastActivityAt","desc"]});
 const [note,say]=useState(""),[expanded,show]=useState("");
 if(!w||w.hostId!==host.id)return null;
 function open(path:string){
  try{layout.open(documentTarget(path),{placement:{type:"focused"}});
   navigation?.openWorkspace({workspaceId:id,serverId:host.id})}
  catch{say(tr("无法打开，请检查文件位置。","Check the file location."))}
 }
 const remove=async(path:string)=>{
  try{await api.workspaces.ref(w.ref).setMetadata({[reviewKey]:files.filter(p=>p!==path)})}
  catch{say(tr("未能更新，请稍后重试。","Update failed. Try again later."))}
 };
 const style={backgroundColor:c.surface0,borderRadius:14,borderWidth:1,borderColor:v.line,padding:18,gap:12};
 const row={flexDirection:"row" as const,alignItems:"center" as const,gap:12,flexWrap:"wrap" as const};
 return <>
  {agents.map(a=><PendingAgent key={a.key} {...props} agent={a.id}/>)}
  {files.filter(p=>resolve(p).toLocaleLowerCase().includes(term)).map(p=>{
    const path=resolve(p),available=data?.paths.includes(path);
    return <View key={p} style={style}>
     <View style={row}>
      <FileMark {...{theme,path}}/>
      <View style={{flex:1,minWidth:115,gap:6}}>
       <Text style={{fontSize:uiSize(theme,15),fontWeight:"600",color:v.ink}} numberOfLines={2}>{path}</Text>
       <Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{w.projectDisplayName||w.name} · {data===undefined?tr("核对中…","Checking…"):available?tr("待审阅","Awaiting review"):tr("当前列表中未找到","Missing from list")}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={()=>show(expanded===p?"":p)} style={{padding:7}}><Text style={{color:v.emphasis,fontSize:uiSize(theme,13)}}>{expanded===p?tr("收起","Collapse"):tr("查看关联","Related")}</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={!available} onPress={()=>open(path)} style={{backgroundColor:v.accent,padding:10,borderRadius:9,opacity:available?1:.4}}><Text style={{color:v.onAccent,fontSize:uiSize(theme,14)}}>{tr("打开文档","Open document")}</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("移出待处理 ","Remove from inbox ")+path} onPress={()=>void remove(p)} style={{padding:6}}><Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tr("移出","Remove")}</Text></Pressable>
     </View>
     {expanded===p&&data&&<Related {...props} {...{path,meta,open,data}} workspace={id} queued/>}
    </View>
  })}
  {!!note&&<Text style={{color:c.statusDanger}}>{note}</Text>}
 </>;
}
function PendingAgent({id,agent,theme,host,navigation}:Group&{agent:string}){
 const a=useAgent(agent),w=useWorkspace(id),c=theme.colors,v=palette(c);
 if(!a||!w||a.hostId!==host.id||w.hostId!==host.id)return null;
 const run=parseRun(w.metadata[runKey(agent)]);
 const missing=run?.remaining?.join("、");
 const label=a.attentionReason==="permission"?tr("等待你的确认","Awaiting approval"):a.status==="error"?tr("任务未完成","Incomplete task"):missing?tr("还差 ","Remaining ")+missing:tr("请查看任务进度","Check task progress");
 return <View style={{backgroundColor:c.surface0,borderWidth:1,borderColor:v.line,padding:18,borderRadius:15,gap:14}}>
  <View style={{flexDirection:"row",alignItems:"center",gap:9}}>
   <View style={{backgroundColor:v.soft,padding:8,borderRadius:9}}><Icon name="Clock3" size={17} color={v.emphasis}/></View>
   <Text style={{fontSize:uiSize(theme,14),fontWeight:"600",color:v.emphasis,flex:1}}>{label}</Text>
   <Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{w.projectDisplayName||w.name}</Text>
  </View>
  <Text style={{fontSize:uiSize(theme,16),lineHeight:leading(theme,24),color:v.ink,fontWeight:"500"}} numberOfLines={2}>{a.title||tr("未命名任务","Untitled task")}</Text>
  <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:10,borderColor:v.line,borderTopWidth:1,paddingTop:14}}>
   <View style={{flex:1,minWidth:150,gap:6}}>
    {run?.steps.filter(s=>s.kind==="write"&&s.state==="done").map(s=><View key={s.id} style={{flexDirection:"row",alignItems:"center",gap:9}}>
     <FileMark path={s.target} compact theme={theme}/><Text style={{flexShrink:1,color:v.ink,fontSize:uiSize(theme,14)}}>{s.target}</Text>
     <Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{tr("已保存","Saved")}</Text>
    </View>)}
   </View>
   <Pressable accessibilityRole="button" onPress={()=>navigation?.openAgent({agentId:agent,serverId:host.id})} style={{backgroundColor:v.accent,borderRadius:9,padding:11}}>
    <Text style={{fontSize:uiSize(theme,14),color:v.onAccent}}>{missing?tr("回到对话继续","Continue in chat"):tr("查看对话","Open chat")}</Text>
   </Pressable>
  </View>
 </View>;
}
export function Inbox(props:Props){
 const spaces=useWorkspaces({hosts:[props.host.id],where:w=>(!props.folder||props.folder===w.id)&&!w.background&&!w.archivingAt,orderBy:["lastPromptAt","desc"]});
 const [empty,set]=useState(false);
 return <View style={{gap:10,marginTop:24}}>
  <Text style={{fontSize:uiSize(props.theme,17),fontWeight:"600",color:props.theme.colors.foreground}}>{tr("待审阅与对话提醒","Reviews and chat alerts")}</Text>
  <View style={{gap:10}} onLayout={e=>set(e.nativeEvent.layout.height<1)}>
   {spaces.map(s=><PendingSpace key={s.key} id={s.id} {...props}/>)}
  </View>
  {empty&&<Text style={{textAlign:"center",color:props.theme.colors.foregroundMuted,padding:24}}>{props.term?tr("没有匹配的事项","No matching items"):tr("暂无待审阅文件或对话提醒。","No pending reviews or chat alerts.")}</Text>}
 </View>;
}
