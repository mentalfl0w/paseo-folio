import {tr} from "./lang";
import {CommandPanel} from "./command-panel";
import {bindPassages,clearSources,savedSources,reveal,type Passage} from "./passage";
import {catalogRpc,type Listing} from "../shared/catalog";
import {documentTarget} from "./reader-target";
import {useRpc} from "@getpaseo/plugin/client";
function resolvePath(data:Listing,p:{fileId?:string;path:string}){
 const matches=p.fileId?Object.keys(data.ids).filter(path=>data.ids[path]===p.fileId):[];
 const path=p.fileId?(matches.length===1?matches[0]:""):p.path;
 if(!path||!data.paths.includes(path)||!path.toLowerCase().endsWith(".docx"))throw Error("missing");
 return path;
}
function Sources({pop,back}:{pop:PluginComposerPillPopoverProps;back:()=>void}){
 const scope=JSON.stringify([pop.host.id,pop.workspaceId,pop.agentId]);
 const [confirm,ask]=useState(false),[message,say]=useState(""),[busy,wait]=useState(false);
 const api=useWorkspaceLayout(pop.workspaceId),list=useRpc(catalogRpc),rows=savedSources(scope);
 const style={fontSize:uiSize(pop.theme,15),color:pop.theme.colors.foreground};
 const button=(name:string,fn:()=>void,key=name)=><Pressable key={key} accessibilityRole="button" accessibilityLabel={name} disabled={busy} style={{minHeight:46,justifyContent:"center",padding:10}} onPress={fn}><Text style={style}>{name}</Text></Pressable>;
 return <ScrollView style={{maxHeight:380,maxWidth:350}}>
  {button(tr("返回工具","Back to tools"),back)}
  <Text style={{...style,padding:10}}>{message||(rows.length?tr("本机最近引用，含草稿","Local sources, including drafts"):tr("本对话暂无定位记录","No sources for this chat"))}</Text>
  {!!rows.length&&button(confirm?tr("确认清除定位记录","Confirm removal"):tr("清除本对话定位记录","Clear sources for this chat"),()=>{if(!confirm)return ask(true);say(clearSources(scope)?tr("定位记录已清除，原消息保留。","Locations cleared. Messages kept."):tr("清除失败","Could not clear"));ask(false)})}
  {rows.map(row=>button(row.path+tr(" · 第"," · Paragraph")+(row.index+1)+tr("段","paragraphs"),async()=>{
    wait(true);
    try{
     const path=resolvePath(await list({workspace:pop.workspaceId}),row);
     const tab=api.open(documentTarget(path),{placement:{type:"focused"}});
     reveal(JSON.stringify([pop.host.id,pop.workspaceId,tab.tabId]),{...row,path,paragraph:"",label:""});
     pop.close();
    }catch{say(tr("无法确认原文件，请检查位置和权限。","Check source path and permissions."))}finally{wait(false)}
  },row.key))}
 </ScrollView>;
}
import {useWorkspaceLayout} from "@getpaseo/plugin/client";
import {uiSize} from "./visual";
import {reading,keepParagraph} from "./chat-reading";
import {FileMark} from "./file-mark";
import {changeDisplay,useSimple} from "./display";
import {useScene} from "./scene";
import {locate,anchorKey,mapShelf} from "./locations";
import {shelf} from "./shelf";
import {useCatalog} from "./use-catalog";
import React,{useEffect,useRef,useState} from "react";
import {View,Text,Pressable,ScrollView,TextInput} from "react-native";
import {Icon,ComposerPill} from "@getpaseo/plugin/client/ui";
import {useAgent,useComposers,useWorkspace,type PluginComposerPillItemProps,type PluginComposerPillPopoverProps,type PluginHostProps} from "@getpaseo/plugin/client";
import {records} from "./results";
import {manualRecords} from "../shared/manual-copy";
import {foldFooter,enhanceInput} from "./web-chrome";
import {palette} from "./visual";

export function CompactFooter({theme,exit}:{theme:PluginHostProps["theme"];exit:()=>void}){
  const simple=useSimple(),[expanded,toggle]=useState<boolean>(),anchor=useRef<View>(null);
  const more=expanded??!simple,c=theme.colors,v=palette(c);
  useEffect(()=>{if(!more)return foldFooter(anchor.current as unknown as HTMLElement);},[more]);
  const tools=more?tr("收起工具","Hide tools"):tr("更多工具","More tools");
  return <View ref={anchor} collapsable={false} testID={more?"folio-show-tools":"folio-fold-tools"} style={{paddingHorizontal:12,paddingVertical:4,gap:4}}>
    <View style={{flexDirection:"row",padding:3,borderRadius:12,backgroundColor:c.surface2}}>
      {[true,false].map(compact=>{
        const selected=simple===compact;
        return <Pressable key={String(compact)} accessibilityRole="button" accessibilityState={{selected}}
          accessibilityLabel={compact?tr("简洁模式","Simple mode"):tr("完整模式","Full mode")}
          onPress={()=>{if(!selected){toggle(undefined);changeDisplay(compact)}}}
          style={{flex:1,minHeight:44,padding:5,alignItems:"center",justifyContent:"center",borderRadius:10,backgroundColor:selected?c.surface0:"transparent"}}>
          <Text style={{fontSize:uiSize(theme,14),color:selected?v.emphasis:c.foregroundMuted,fontWeight:selected?"600":"400"}}>{compact?tr("简洁","Simple"):tr("完整","Full")}</Text>
        </Pressable>
      })}
    </View>
    <View style={{flexDirection:"row",alignItems:"center"}}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("返回 Paseo","Back to Paseo")} onPress={exit}
        style={{minHeight:44,flex:1,flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:4}}>
        <Icon name="ArrowLeft" size={16} color={c.foregroundMuted}/>
        <Text style={{flexShrink:1,fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tr("返回 Paseo","Back to Paseo")}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={tools} accessibilityState={{expanded:more}} onPress={()=>toggle(!more)}
        style={{minHeight:44,flexShrink:1,flexDirection:"row",gap:6,paddingHorizontal:4,alignItems:"center"}}>
        <Icon name={more?"ChevronUp":"Ellipsis"} size={16} color={c.foregroundMuted}/>
        <Text style={{flexShrink:1,fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tools}</Text>
      </Pressable>
    </View>
  </View>;
}

function useFiles({host,workspaceId,agentId}:PluginComposerPillPopoverProps|PluginComposerPillItemProps){
  const workspace=useWorkspace(workspaceId),agent=useAgent(agentId);
  const meta=workspace?.metadata;
  const files=React.useMemo(()=>{
    if(!meta)return [];
    const rows=records(meta).filter(r=>r.agent===agentId);
    const paths=new Set(rows.map(r=>r.path));
    const copies=manualRecords(meta).filter(r=>paths.has(r.source));
    return [...new Set([...rows,...copies].sort((a,b)=>b.at-a.at).flatMap(r=>[r.path,...(typeof r.source==="object"?r.source?.inputs??[]:[])]))].slice(0,10);
  },[meta,agentId]);
  if(!agent||!workspace||agent.hostId!==host.id||workspace.hostId!==host.id||
    agent.workspaceId!==workspaceId||workspace.directory!==agent.cwd||agent.metadata["folio.office"]!==true)return null;
  return files;
}
function FileChoices(props:PluginComposerPillPopoverProps){
  const files=useFiles(props),[composer]=useComposers({agentId:props.agentId});
  const c=props.theme.colors,v=palette(c);
  const ui=Math.max(props.theme.fontSize?.base??14,15);
  const w=useWorkspace(props.workspaceId);
  const [query,search]=useState("");
  const [selection,select]=useState<string[]|null>(null);
  const multi=selection!==null;
  function insert(names:string[]){
    if(!composer||!files||!names.length)return;
    composer.insertText(names.map(name=>"“"+name+"”").join("、"));
    props.close();
    void composer.focus().catch(()=>{});
  }
  const {data}=useCatalog(props.workspaceId,files&&w?.hostId===props.host.id?w.directory:null);
  const pins=shelf(w?.metadata??{}).pins.map(mapShelf(w?.metadata[anchorKey],data)).filter(p=>data?.paths.includes(p));
  const paths=[...new Set([...pins,...(files??[]).map(p=>locate(data,p)),...(data?.paths??[])])].filter(p=>p.toLowerCase().includes(query.trim().toLowerCase()));
  if(!files)return null;
  return <View style={{padding:14,gap:8,width:320,maxWidth:"100%"}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
    <Text style={{fontSize:ui+2,fontWeight:"600",color:v.ink}}>{tr("引用资料","Reference files")}</Text>
      <Pressable accessibilityRole="button" onPress={()=>select(multi?null:[])} style={{padding:7}}>
        <Text style={{color:v.emphasis,fontSize:ui}}>{multi?tr("取消多选","Cancel selection"):tr("多选","Select multiple")}</Text>
      </Pressable>
    </View>
    <TextInput accessibilityLabel={tr("按文件名查找","Find by name")} value={query} onChangeText={search} placeholder={tr("搜索当前文件夹里的资料","Search this folder")} autoFocus placeholderTextColor={c.foregroundMuted} style={{color:v.ink,fontSize:ui,padding:10,backgroundColor:v.canvas,borderRadius:9}}/>
    <ScrollView key={query} keyboardShouldPersistTaps="handled" style={{maxHeight:240}}>
      {paths.slice(0,40).map(path=><Pressable key={path} accessibilityRole={multi?"checkbox":"button"}
        accessibilityState={multi?{checked:selection.includes(path)}:undefined}
        accessibilityLabel={(multi?tr("选择 ","Select "):tr("引用 ","Quote "))+path} disabled={!composer}
        style={{flexDirection:"row",gap:8,alignItems:"center",minHeight:44,paddingVertical:10}}
        onPress={()=>{
          if(!multi)return insert([path]);
          select(prev=>prev===null?null:prev.includes(path)?prev.filter(p=>p!==path):[...prev,path]);
        }}>
        {multi&&<Icon name={selection.includes(path)?"CheckCircle":"Circle"} size={16} color={selection.includes(path)?v.emphasis:c.foregroundMuted}/>}
        <FileMark path={path} theme={props.theme} compact/>
        <Text numberOfLines={2} style={{fontSize:ui,color:c.foreground,flex:1}}>{path}</Text>
        <Text style={{fontSize:ui-1,color:c.foregroundMuted}}>{pins.includes(path)?tr("我的收藏","Favorites"):files?.includes(path)?tr("本次对话","This chat"):tr("文件夹","Folders")}</Text>
      </Pressable>)}
      {!paths.length&&<Text style={{fontSize:ui-1,color:c.foregroundMuted}}>{data===undefined?tr("读取中…","Loading…"):tr("没有匹配的文件","No matching files")}</Text>}
    </ScrollView>
    {multi&&<View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
      <Pressable accessibilityRole="button" disabled={!selection.length} style={{padding:8}} onPress={()=>select([])}>
        <Text style={{fontSize:ui-1,color:c.foregroundMuted}}>{tr("清空选择","Clear selection")}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!selection.length||!composer} onPress={()=>insert(selection)}
        style={{backgroundColor:v.accent,borderRadius:9,paddingHorizontal:14,paddingVertical:9,opacity:selection.length?1:.45}}>
        <Text style={{color:v.onAccent,fontSize:ui}}>{tr("插入","Insert")}{selection.length} {tr("个引用","references")}</Text>
      </Pressable>
    </View>}
    <Text style={{fontSize:ui-1,color:c.foregroundMuted}}>{paths.length>40||data?.partial?tr("仅显示部分文件，请缩小查找范围。","Partial results. Narrow your search."):data===null?tr("文件夹暂时不可用。","Folder unavailable."):multi?tr("切换搜索会保留选择，只插入文件名。","Search keeps your selections. Only names are inserted."):tr("点击文件即可插入名称，确认后再发送。","Click to insert the name. Review before sending.")}</Text>
  </View>;
}
function ChatTools({pop,large,resize,files,web}:{files:boolean;web:boolean;pop:PluginComposerPillPopoverProps;large:boolean;resize:()=>void}){
  const [browse,open]=useState<"sources"|"file"|"templates"|"skills"|null>(null);
  const ui=Math.max(15,pop.theme.fontSize?.base??14),c=pop.theme.colors,v=palette(c);
  if(browse==="sources")return <Sources pop={pop} back={()=>open(null)}/>;
  if(browse==="file")return <FileChoices {...pop}/>;
  if(browse)return <CommandPanel key={JSON.stringify([pop.host.id,pop.workspaceId,pop.agentId])} pop={pop} skills={browse==="skills"} back={()=>open(null)}/>;
  function item(label:string,icon:string,run:()=>void){
    return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run}
      style={({pressed})=>({flexDirection:"row",alignItems:"center",minHeight:48,gap:12,paddingHorizontal:14,borderRadius:10,backgroundColor:pressed?v.soft:"transparent"})}>
      <Icon name={icon} size={ui+3} color={v.emphasis}/>
      <Text style={{fontSize:ui,color:v.ink}}>{label}</Text>
    </Pressable>;
  }
  return <View style={{padding:6,minWidth:210}}>
    {files&&item(tr("引用文件","Attach reference"),"Files",()=>open("file"))}
    {item(tr("办公模板","Templates"),"FileText",()=>open("templates"))}
    {item(tr("技能与命令","Skills and commands"),"Sparkles",()=>open("skills"))}
    {web&&item(tr("引用来源","Sources"),"Quote",()=>open("sources"))}
    {web&&item(large?tr("恢复字号","Reset text size"):tr("放大字号","Larger text"),"Type",()=>{pop.close();resize()})}
  </View>;
}
export function OfficeInput(props:PluginComposerPillItemProps){
  const anchor=useRef<View>(null),files=useFiles(props),active=!!files;
  const composers=useComposers({agentId:props.agentId});
  const latest=useRef(composers);
  const busy=useRef(false);
  busy.current=useAgent(props.agentId)?.status==="running";
  latest.current=composers;
  const api=useWorkspaceLayout(props.workspaceId);
  const scope=JSON.stringify([props.host.id,props.workspaceId,props.agentId]);
  const web=props.layout.platform==="web";
  const list=useRpc(catalogRpc);
  const [warning,warn]=useState("");
  const resolver=React.useCallback(async(p:Passage)=>{
   try{const path=resolvePath(await list({workspace:props.workspaceId}),p);warn("");return path}
   catch{warn(tr("无法确认原文件","Source unverified"));throw Error("missing")}
  },[list,props.workspaceId]);
  useEffect(()=>{
    if(web)return bindPassages(anchor.current as unknown as HTMLElement,scope,api,props.agentId,props.theme.fontSize?.base??14,props.layout.compact,resolver);
  },[scope,web,api,resolver,props.theme.fontSize?.base,props.layout.compact]);
  const [large,zoom]=useState(false);
  const restore=useRef<(()=>void)|undefined>(undefined);
  React.useLayoutEffect(()=>{
    restore.current?.();
    restore.current=undefined;
  },[large]);
  function resize(){
    restore.current=keepParagraph(anchor.current as unknown as HTMLElement);
    zoom(x=>!x);
  }
  useScene(props.host.id,props.workspaceId,props.agentId,active);
  useEffect(()=>{
    if(!web)return;
    const node=anchor.current as unknown as HTMLElement;
    const release=enhanceInput(node,props.theme.colors,props.theme.fontSize);
    const stop=reading(node,props.theme.colors,()=>latest.current.length===1?latest.current[0]:undefined,()=>busy.current,props.theme.fontSize?.base);
    return ()=>{stop?.();release?.()};
  },[web,props.agentId,props.host.id,props.theme.colors,props.theme.fontSize?.base,props.theme.fontSize?.content]);
  
  return <View ref={anchor} collapsable={false} testID={large?"folio-composer-large":"folio-composer"} style={{flexDirection:"row",alignItems:"center",gap:6}}>
    {!!warning&&<Text accessibilityLiveRegion="polite" style={{fontSize:uiSize(props.theme,14),color:props.theme.colors.foreground}}>{warning}</Text>}
    <ComposerPill icon="SlidersHorizontal" label={tr("工具","Tools")} onPress={()=>props.openPopover(function Panel(pop){
      return <ChatTools pop={pop} large={large} resize={resize} files={!!files} web={web}/>;
    })}/>
  </View>;
}
