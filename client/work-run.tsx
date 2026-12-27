import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import {LiveActivity} from "./live-activity";
import {useSimple} from "./display";
import { palette } from "./visual";
import {progress} from "./progress";
import { Icon } from "@getpaseo/plugin/client/ui";
import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import {useAgent,usePaseo,useWorkspace,type PluginChatFooterItemProps} from "@getpaseo/plugin/client";
import {parseRun,runKey} from "../shared/work-run";
function ProgressDots({color}:{color:string}){
  const [phase,setPhase]=useState(0);
  React.useEffect(()=>{
    const timer=setInterval(()=>setPhase(n=>(n+1)%3),400);
    return ()=>clearInterval(timer);
  },[]);
  return <View style={{flexDirection:"row",gap:3,alignItems:"center"}}>
    {[0,1,2].map(i=><View key={i} style={{width:5,height:5,borderRadius:3,backgroundColor:color,opacity:i===phase?1:0.32}}/>)}
  </View>;
}
type Props=PluginChatFooterItemProps & {workspaceId:string;mode?:"live"|"details";turn?:number};
export function WorkRunCard({agentId,workspaceId,theme,host,mode="live",turn}:Props){
  const simple=useSimple();
  const data=useWorkspace(workspaceId,w=>w.hostId===host.id?parseRun(w.metadata[runKey(agentId)]):undefined);
  const [expanded,setExpanded]=useState(false);
  const agent=useAgent(agentId),api=usePaseo();
  const live=mode==="live"&&agent?.hostId===host.id&&agent.metadata["folio.office"]===true&&
    (agent.status==="running"||agent.status==="initializing"||agent.attentionReason==="permission");
  const [verified,setVerified]=useState<number>();
  React.useEffect(()=>{
    let mounted=true;
    setVerified(undefined);
    if(!live||!data)return;
    void api.agents.ref(agentId).timeline.refetch({direction:"tail",limit:1,wholeTurns:true,projection:"projected"}).then(page=>{
      if(!mounted||page.error||page.gap||page.staleCursor||page.agentId!==agentId)return;
      const entry=page.entries.filter(e=>e.seqStart>=(page.activeSegmentStartSeq??0)&&!page.retirements?.some(r=>e.seqEnd>=r.retireFromSeq&&e.seqStart<r.seq)&&(e.item.type==="user_message"||e.item.type==="provider_switch")).sort((a,b)=>b.seqStart-a.seqStart)[0];
      if(entry?.item.type==="user_message")setVerified(entry.seqStart);
    }).catch(()=>{});
    return ()=>{mounted=false};
  },[api,agentId,live,data?.turn]);
  const c=theme.colors,v=palette(c);
  const current=live&&data?.turn===verified?data:undefined;
  const permission=agent?.attentionReason==="permission";
  if(live&&!current?.steps.some(s=>s.state==="failed")){
    const status=progress(current??undefined,verified,permission);
    const files=[...new Set(current?.steps.filter(s=>s.state==="done"&&s.kind==="read").map(s=>s.target)??[])];
    const showInputs=!permission&&files.length>0&&status.title===tr("正在生成回复","Generating reply");
    if(simple)return <LiveActivity key={verified??"starting"} theme={theme} run={current??undefined} permission={permission}/>;
    return <View style={{marginVertical:10,maxWidth:480,width:"100%",gap:12,padding:15,borderRadius:15,backgroundColor:c.surface0,borderWidth:1,borderColor:v.line}}>
      <View style={{flexDirection:"row",gap:10,alignItems:"center"}}>
        <View style={{width:32,height:32,alignItems:"center",justifyContent:"center",borderRadius:10,backgroundColor:c.surface1}}>
          <Icon name={permission?"CircleHelp":"Sparkles"} size={18} color={permission?c.statusWarning:c.foreground}/>
        </View>
        <View accessibilityLiveRegion="polite" style={{flex:1,gap:3}}>
          <Text style={{fontWeight:"600",fontSize:uiSize(theme,15),color:c.foreground}}>{status.title}</Text>
          {!!status.hint&&!showInputs&&<Text numberOfLines={2} style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{status.hint}</Text>}
        </View>
        {!permission&&<ProgressDots color={c.foreground}/>}
      </View>
      {showInputs&&<View style={{borderTopWidth:1,borderColor:v.line,paddingTop:12,gap:8}}>
        <View style={{flexDirection:"row",alignItems:"center",gap:7}}>
          <Icon name="CheckCircle" size={16} color="#279678"/>
          <Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,13)}}>{status.hint}</Text>
        </View>
        <Text numberOfLines={2} style={{fontSize:uiSize(theme,13),lineHeight:leading(theme,19),color:c.foreground,paddingLeft:23}}>{files.slice(0,3).join("   ·   ")}{files.length>3?tr(" 等"," and more"):""}</Text>
      </View>}
    </View>
  }
  if(!data||!data.steps.length)return null;
  const done=data.steps.filter(s=>s.state==="done").length,failed=data.steps.filter(s=>s.state==="failed").length,running=data.steps.length-done-failed;
  if(mode==="live"&&!failed&&!running)return null;
  if(mode==="details" && (failed || running || data.turn!==turn))return null;
  const rows=expanded?data.steps:data.steps.slice(-5);
  const label={read:tr("读取","Read"),search:tr("检索","Search"),write:tr("生成或另存","Create or save as")};
  return <View style={{maxWidth:720,width:"100%",paddingVertical:5,gap:6,marginVertical:2}}>
    <Pressable accessibilityRole="button" accessibilityLabel={expanded?tr("收起办公工具执行","Hide office tools"):tr("展开办公工具执行","Show office tools")} accessibilityState={{expanded}} onPress={()=>setExpanded(x=>!x)}
      style={{flexDirection:"row",alignItems:"center",gap:8}}>
      <View style={{width:18,height:22,alignItems:"center",justifyContent:"center"}}>
        <Icon name={failed?"AlertCircle":running?"Loader":"CheckCircle"} size={15} color={failed?c.statusDanger:c.foregroundMuted}/>
      </View>
      <View style={{flex:1,minWidth:0,gap:8,flexDirection:"row",alignItems:"center",flexWrap:"wrap"}}>
        <Text style={{fontWeight:"500",color:c.foregroundMuted,fontSize:uiSize(theme,13)}}>{tr("处理过程","Activity")}</Text>
        <Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{tr("已完成","Completed")}{done} {tr("步","steps")}{failed?" · "+failed+tr(" 失败"," failed"):""}{running?" · "+running+tr(" 进行中"," running"):""}{data.omitted?tr(" · 另有较早记录未保留"," · Earlier records unavailable"):""}</Text>
      </View>
      <Icon name={expanded?"ChevronUp":"ChevronDown"} size={16} color={c.foregroundMuted}/>
    </Pressable>
    {(expanded||running>0||failed>0) && <View style={{gap:8,borderTopWidth:1,borderColor:v.line,paddingTop:9}}>
    {rows.map(s=><View key={s.id} style={{flexDirection:"row",alignItems:"center",gap:8}}>
      <Text style={{color:s.state==="done"?"#25826e":s.state==="failed"?"#b66a42":c.foregroundMuted,fontSize:uiSize(theme,13),width:20}}>{s.state==="done"?"✓":s.state==="failed"?"×":"…"}</Text>
      <Text numberOfLines={2} style={{flex:1,color:c.foreground,fontSize:uiSize(theme,13)}}>{label[s.kind]}　{s.target}</Text>
      <Text style={{fontSize:uiSize(theme,11),color:c.foregroundMuted}}>{s.note==="replayed"?tr("复用已有成果","Reused existing output"):s.note==="conflict"?tr("重名 · 未覆盖","Name conflict · Kept original"):s.state==="done"?tr("完成","Done"):s.state==="failed"?tr("未完成","Incomplete"):tr("执行中","Running")}</Text>
    </View>)}
    {data.steps.length>5&&!expanded&&<Pressable accessibilityRole="button" onPress={()=>setExpanded(x=>!x)} style={{alignSelf:"flex-start",paddingVertical:5}}>
      <Text style={{color:"#25826e",fontSize:uiSize(theme,12)}}>{expanded?tr("收起","Collapse"):tr("查看全部 ","View all ")+data.steps.length+tr(" 步"," steps")}</Text>
    </Pressable>}
    {!!data.omitted&&<Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,11)}}>{tr("较早","Earlier")}{data.omitted} {tr("步未保留","steps unavailable")}</Text>}
    {!!failed&&<Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{tr("请查看失败步骤及助手回复；已保存成果不会被自动删除。","Check the failed step and agent reply. Saved outputs are kept.")}</Text>}
    </View>}
  </View>;
}
