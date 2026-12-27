import {toolState} from "../shared/tool-state";
import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import { palette } from "./visual";
import { Icon } from "@getpaseo/plugin/client/ui";
import React,{useEffect,useState} from "react";
import {View,Text,Pressable} from "react-native";
import {useAgent,useRpc,useWorkspace,usePaseo,type PluginScreenProps} from "@getpaseo/plugin/client";
import {pluginInventoryRpc,sessionCapabilityRpc,type PluginInfo,type SessionCapability} from "../shared/capability";
import {parseRun,runKey} from "../shared/work-run";
type Base=Pick<PluginScreenProps,"theme"|"host">;
export function PluginInventory({theme,host}:Base){
  const c=theme.colors,v=palette(c),fetch=useRpc(pluginInventoryRpc);
  const [state,setState]=useState<"loading"|"ready"|"unavailable">("loading"),[list,setList]=useState<PluginInfo[]>([]),[partial,setPartial]=useState(false),[rev,bump]=useState(0),[open,toggle]=useState(false);
  useEffect(()=>{
    let live=true;setState("loading");setList([]);setPartial(false);
    fetch({}).then(r=>{if(live){setState(r.status);setList(r.plugins);setPartial(r.partial)}}).catch(()=>{if(live)setState("unavailable")});
    return()=>{live=false};
  },[fetch,host.id,rev]);
  const muted={color:c.foregroundMuted,fontSize:uiSize(theme,13),lineHeight:leading(theme,20)};
  const status={running:tr("运行中","Running"),disabled:tr("已禁用","Disabled"),failed:tr("启动失败","Failed to start")};
  return <View style={{borderWidth:1,borderColor:v.line,borderRadius:10,padding:14,gap:10,backgroundColor:c.surface0}}>
    <View style={{flexDirection:"row",justifyContent:"space-between",flexWrap:"wrap",alignItems:"center"}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:7}}><Icon name="Puzzle" size={18} color={v.ink}/><Text style={{color:c.foreground,fontWeight:"600",fontSize:uiSize(theme,15)}}>{tr("主机插件","Host plugins")}</Text></View>
      <Pressable accessibilityRole="button" disabled={state==="loading"} onPress={()=>bump(x=>x+1)}><Text style={muted}>{state==="loading"?tr("读取中…","Loading…"):tr("刷新插件","Refresh plugins")}</Text></Pressable>
    </View>
    {state==="unavailable"?<Text style={muted}>{tr("当前主机无法通过 Paseo CLI 读取插件状态。请在 Paseo 原生插件设置中查看和管理。","Plugin status unavailable via CLI. Manage plugins in Paseo settings.")}</Text>:state==="loading"?<Text style={muted}>{tr("读取 Paseo 已配置插件…","Loading configured plugins…")}</Text>:<>
      <Text style={muted}>{list.length} {tr("个已配置 ·","configured · ")}{list.filter(p=>p.status==="running").length} {tr("个运行中","running")}{partial?tr(" · 部分结果"," · Partial results"):""}</Text>
      {(open?list:list.slice(0,4)).map(p=><View key={p.id} style={{gap:3,paddingVertical:7,borderTopWidth:1,borderColor:c.border}}>
        <View style={{flexDirection:"row",justifyContent:"space-between",flexWrap:"wrap",alignItems:"center",gap:10}}>
          <Text numberOfLines={2} style={{flex:1,color:c.foreground,fontSize:uiSize(theme,14),fontWeight:"500"}}>{p.name}</Text>
          <Text style={{color:p.status==="running"?"#25826e":p.status==="failed"?"#b66a42":c.foregroundMuted,fontSize:uiSize(theme,12)}}>{status[p.status]}</Text>
        </View>
        {p.name!==p.id&&<Text numberOfLines={1} style={muted}>{p.id}</Text>}
      </View>)}
      {list.length>4&&<Pressable accessibilityRole="button" onPress={()=>toggle(!open)}><Text style={{fontSize:uiSize(theme,13),color:"#25826e"}}>{open?tr("收起","Collapse"):tr("查看所有插件","View all plugins")}</Text></Pressable>}
      <Text style={muted}>{tr("安装、启用、更新及信任确认仍由 Paseo 原生插件设置负责。","Use Paseo plugin settings to install, enable, update and approve plugins.")}</Text>
    </>}
  </View>;
}
export function SessionCapabilityCard({theme,host,workspace,id}:Base&{workspace:string;id:string}){
  const c=theme.colors,fetch=useRpc(sessionCapabilityRpc), api=usePaseo();
  const [snapshot,setSnapshot]=useState<SessionCapability|null>(null),[loading,setLoading]=useState(true),[rev,bump]=useState(0),[recent,setRecent]=useState<string[]>([]),[segment,setSegment]=useState<number>();
  const requested=useAgent(id)?.metadata?.["folio.mcp.names"];
  const configs=Array.isArray(requested)?requested.filter((x):x is string=>typeof x==="string"&&/^folio_[a-z0-9_-]{1,40}$/.test(x)):[];
  const work=useWorkspace(workspace,w=>w.hostId===host.id?parseRun(w.metadata[runKey(id)]):undefined);
  useEffect(()=>{
    let live=true;setLoading(true);setSnapshot(null);setRecent([]);setSegment(undefined);
    fetch({workspace,agent:id}).then(r=>{if(live)setSnapshot(r.snapshot)}).catch(()=>{}).finally(()=>{if(live)setLoading(false)});
    api.agents.ref(id).timeline.refetch({direction:"tail",projection:"projected",limit:80}).then(r=>{
      if(!live||r.error||r.agentId!==id||r.gap||r.staleCursor)return;
      setSegment(r.activeSegmentStartSeq??0);
      const found=new Map<string,string>();
      for(const e of [...r.entries].sort((a,b)=>b.seqStart-a.seqStart)){
        if(e.seqStart<(r.activeSegmentStartSeq??0)||r.retirements?.some(t=>e.seqEnd>=t.retireFromSeq&&e.seqStart<t.seq))continue;
        const t=e.item;if(t.type==="provider_switch")break;
        if(t.type!=="tool_call"||!t.mcp)continue;
        const {server,tool}=t.mcp;
        if(server==="paseo"&&["folio_search","folio_read","folio_office","folio_chat_search"].includes(tool))continue;
        if(!/^[\w.:-]{1,128}$/.test(server)||!/^[\w.:-]{1,128}$/.test(tool))continue;
        const k=server+" / "+tool;
        if(!found.has(k))found.set(k,t.status==="completed"&&!t.error?tr("成功","Succeeded"):t.status==="running"?tr("执行中","Running"):tr("未完成","Incomplete"));
      }
      setRecent([...found].slice(0,8).map(([k,v])=>k+" · "+v));
    }).catch(()=>{});
    return()=>{live=false};
  },[fetch,api,workspace,id,host.id,rev]);
  const muted={color:c.foregroundMuted,fontSize:uiSize(theme,12),lineHeight:leading(theme,19)};
  const label={folio_search:tr("检索","Search"),folio_read:tr("读取","Read"),folio_office:tr("Office 生成","Create Office files")};
  return <View style={{gap:9,padding:12,borderWidth:1,borderColor:c.border,borderRadius:10}}>
    <View style={{flexDirection:"row",justifyContent:"space-between",flexWrap:"wrap"}}>
      <Text style={{color:c.foreground,fontSize:uiSize(theme,14),fontWeight:"600"}}>{tr("办公工具兼容性","Office tool compatibility")}</Text>
      <Pressable accessibilityRole="button" style={{minHeight:44,justifyContent:"center"}} disabled={loading} onPress={()=>bump(x=>x+1)}><Text style={muted}>{loading?tr("检测中…","Checking…"):tr("刷新能力","Refresh capabilities")}</Text></Pressable>
    </View>
    {!snapshot?<Text style={muted}>{loading?tr("读取会话启动记录…","Reading session startup…"):tr("暂无本次会话启动记录。重新打开会话或发起新任务后可查看。","No startup records. Reopen the session or start a task.")}</Text>:<>
      <Text style={muted}>{tr("偏好：","Preference ")}{snapshot.route==="builtin"?tr("内置优先","Prefer built-in"):snapshot.route==="external"?tr("第三方优先","Prefer plugins"):tr("未开启任务办公工具","Office tools off")}</Text>
      <Text style={muted}>{tr("宿主工具传输：","Host tool transport ")}{snapshot.toolTransport?tr("支持","Supported"):tr("不支持","Unsupported")}　{tr("·　外部 MCP：","· External MCP ")}{snapshot.mcpTransport?tr("已声明支持","Advertised"):tr("启动时未声明","Not advertised at startup")}</Text>
      {snapshot.route!=="off"&&<Text style={{...muted,color:c.foreground}}>{toolState(snapshot,"folio_read").availability!=="registered"
        ?tr("此会话无法确认内置读取工具。可在资料库选中段落，核对摘录后发到对话。","Built-in reading is unconfirmed. Select an excerpt in Library and review it before sending.")
        :tr("助手可能按需发现工具。执行成功以对话记录为准。","Tools may load on demand. Check the chat for completed calls.")}</Text>}
      {(["folio_search","folio_read","folio_office"] as const).map(n=>{
        const {availability,latest}=toolState(snapshot,n,work??undefined,segment);
        const status={
          off:tr("本对话未开启","Off for this chat"),unsupported:tr("不支持传输","No transport"),
          blocked:tr("宿主策略禁用","Disabled by host policy"),occupied:tr("同名已占用","Name in use"),
          registered:tr("已登记","Registered"),missing:tr("未登记","Unregistered")
        }[availability];
        const result=latest==="failed"?tr(" · 上次失败"," · Last call failed"):
          latest==="running"?tr(" · 执行中"," · Running"):latest==="done"?tr(" · 上次成功"," · Last call succeeded"):availability==="registered"?tr(" · 未查到本次调用记录"," · No call observed"):"";
        return <View key={n} style={{flexDirection:"row",justifyContent:"space-between",flexWrap:"wrap",gap:8}}>
          <Text style={{color:c.foreground,fontSize:uiSize(theme,13)}}>{label[n]}</Text>
          <Text style={{...muted,flexShrink:1}}>{status}{result}</Text>
        </View>;
      })}
      <Text style={{color:c.foreground,fontSize:uiSize(theme,13),fontWeight:"500"}}>{tr("启动时观察到的外部能力","External capabilities seen at startup")}</Text>
      {snapshot.otherTools.map(t=><Text key={"tool:"+t} style={muted}>{tr("插件工具 ·","Plugin tools · ")}{t}</Text>)}
      {configs.filter(t=>!snapshot.mcpServers.includes(t)).map(t=><Text key={"requested:"+t} style={muted}>{tr("已请求 MCP · ","Requested MCP · ")}{t}</Text>)}
      {snapshot.mcpServers.map(t=><Text key={"mcp:"+t} style={muted}>{tr("MCP 配置 ·","MCP configuration · ")}{t}</Text>)}
      {!configs.length&&!snapshot.otherTools.length&&!snapshot.mcpServers.length&&<Text style={muted}>{tr("本次启动观察未发现；不等于助手没有其他工具。","None detected at startup. Other tools may still exist.")}</Text>}
      {!!recent.length&&<><Text style={{color:c.foreground,fontSize:uiSize(theme,13),fontWeight:"500"}}>{tr("近期其他 MCP 调用","Other recent MCP calls")}</Text>{recent.map(t=><Text key={t} style={muted}>{t}</Text>)}</>}
      <Text style={muted}>{tr("登记不等于实际加载成功；外部能力仅显示启动阶段观察到的名称和近期调用记录。","Registration does not guarantee loading. Only names observed at startup and recent calls appear here.")}</Text>
    </>}
  </View>;
}
