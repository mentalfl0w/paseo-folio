import {plans} from "../shared/plan";
import {remember as rememberSearch} from "./browse-state";
import {tr} from "./lang";
import {uiSize} from "./visual";
import {readFlag,FolderActions,Switcher,AddFolder} from "./folder-controls";
import {folderOrder} from "./folder-order";
import React,{useState,useEffect,useSyncExternalStore} from "react";
import {View,Text,Pressable,ScrollView,TextInput} from "react-native";
import {useAgents,useAgent,useWorkspace,useWorkspaces,type WorkspaceRef,type AgentRef,type PluginSidebarItemProps,type PluginSidebarViewProps} from "@getpaseo/plugin/client";
import {Icon,SidebarRow} from "@getpaseo/plugin/client/ui";
import {forget} from "./browse-state";
import {palette} from "./visual";
import {folioIcon} from "./brand";

const launchers=new Map<string,PluginSidebarItemProps["openScreen"]>();
const page=new Map<string,string>();
const current=new Map<string,string>(),listeners=new Set<()=>void>();
function remember(ref:Pick<WorkspaceRef,"hostId"|"id">){
 if(current.get(ref.hostId)===ref.id)return;
 current.set(ref.hostId,ref.id);
 listeners.forEach(fn=>fn());
}
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
function openFolderPage(ref:WorkspaceRef,section:"files"|"pending"|"new"){
 const open=launchers.get(ref.hostId);
 if(!open)return false;

 remember(ref);
 open({screenId:"home",params:{section,folder:ref.id,focusId:String(Date.now())}});
 return true;
}
export function Commands({theme,host,openScreen,currentScreen}:PluginSidebarItemProps){
 useEffect(()=>{
  launchers.set(host.id,openScreen);
  return ()=>{if(launchers.get(host.id)===openScreen)launchers.delete(host.id)};
 },[host.id,openScreen]);
 const section=currentScreen?.screenId==="home"?currentScreen.params.section:"";
 useEffect(()=>{
  page.set(host.id,section||"");
  listeners.forEach(fn=>fn());
  return ()=>{page.delete(host.id);listeners.forEach(fn=>fn())};
 },[host.id,section]);
 const c=theme.colors;
 const [menu,show]=useState<"switch"|"add"|"">("");
 const spaces=useWorkspaces({hosts:[host.id],orderBy:folderOrder,where:w=>!w.background&&!w.archivingAt});
 const last=useSyncExternalStore(subscribe,()=>current.get(host.id));
 const requested=currentScreen?.screenId==="home"?currentScreen.params.folder:undefined;
 const folder=spaces.find(w=>w.id===(requested||last))??(spaces.length===1?spaces[0]:undefined);
 useEffect(()=>{if(requested&&folder?.id===requested)remember(folder)},[requested,folder?.key]);
 const w=useWorkspace(folder??"");
 function select(id:string){
  remember({hostId:host.id,id});
  show("");
  openScreen({screenId:"home",params:{section:"new",focusId:String(Date.now()),folder:id}});
 }
 function start(){
  if(folder)select(folder.id);
  else show(spaces.length?"switch":"add");
 }
 return <View testID="folio-navigation" style={{paddingHorizontal:8,paddingVertical:3,gap:2}}>
  <SidebarRow id="switch-folder" icon={folioIcon} label={w?.title||w?.name||tr("选择文件夹","Choose folder")}
   onPress={()=>show(menu?"":spaces.length?"switch":"add")}
   trailing={<View style={{flexDirection:"row",alignItems:"center"}}>
    <Pressable accessibilityRole="button" accessibilityLabel={tr("添加工作文件夹","Add workspace")}
      onPress={()=>show(menu==="add"?"":"add")} style={{padding:8}}>
      <Icon name="FolderPlus" size={16} color={c.foregroundMuted}/>
    </Pressable>
    <Pressable accessibilityLabel={tr("办公设置","Office settings")} accessibilityRole="button"
      onPress={()=>{show("");openScreen({screenId:"home",params:{section:"settings"}})}} style={{padding:8}}>
      <Icon name="Settings" size={16} color={c.foregroundMuted}/>
    </Pressable>
   </View>}/>
  {menu==="switch"?<Switcher spaces={spaces} current={folder?.id} theme={theme} select={select} add={()=>show("add")}/>:
   menu==="add"||!spaces.length?<AddFolder theme={theme} select={select} cancel={()=>show("")}/>:
   <SidebarRow id="new-chat" icon="SquarePen" label={tr("新对话","New chat")} onPress={start}/>}
 </View>
}
type ViewProps=PluginSidebarViewProps;
function Thread({view,agent}:{view:ViewProps;agent:AgentRef}){
 const a=useAgent(agent),c=view.theme.colors,v=palette(c);
 const currentId=useSyncExternalStore(subscribe,()=>current.get(agent.hostId));
 if(!a)return null;
 const on=view.active.agent?.key===agent.key&&a.workspace.id===currentId;
 const status=a.attentionReason==="permission"?tr("待确认","Needs approval"):a.status==="running"?tr("处理中","Working"):a.status==="error"?tr("未完成","Incomplete"):"";
 return <Pressable accessibilityRole="button" accessibilityState={{selected:on}} accessibilityLabel={tr("继续对话 ","Resume chat ")+(a.title||tr("新对话","New chat"))} onPress={()=>{remember(a.workspace);view.navigation.openAgent(agent);if(view.layout.compact)view.dismiss()}}
 style={({pressed})=>({flexDirection:"row",alignItems:"center",backgroundColor:on||pressed?c.surface2:"transparent",borderRadius:7,minHeight:view.layout.compact?44:32,paddingVertical:5,paddingHorizontal:8,gap:6})}>
  <Text numberOfLines={1} style={{flex:1,fontSize:view.theme.fontSize?.base??14,color:c.foreground}}>{a.title||tr("新对话","New chat")}</Text>
  {!!(status||a.lastActivityAt)&&<Text style={{fontSize:view.theme.fontSize?.sm??12,color:status?v.emphasis:c.foregroundMuted}}>
   {status||new Date(a.lastActivityAt!).toLocaleDateString(tr("zh-CN","en-US"),{month:"numeric",day:"numeric"})}
  </Text>}
 </Pressable>;
}
function FolderThreads({view,refValue,term,first}:{view:ViewProps;refValue:WorkspaceRef;term:string;first:boolean}){
 const chosen=useSyncExternalStore(subscribe,()=>current.get(refValue.hostId));
 const section=useSyncExternalStore(subscribe,()=>page.get(refValue.hostId));
 const w=useWorkspace(refValue),on=chosen?chosen===refValue.id:view.active.workspace?.key===refValue.key;
 const [actions,manage]=useState(false);
 const [expanded,toggle]=useState<boolean>(),[more,show]=useState(false);
 const title=w?.title||w?.name||w?.projectDisplayName||tr("文件夹","Folders"),match=title.toLowerCase().includes(term);
 const rows=useAgents({where:a=>a.workspace.key===refValue.key&&!a.background&&a.status!=="closed"&&(match||!!a.title?.toLowerCase().includes(term)),orderBy:["lastActivityAt","desc"]});
 useEffect(()=>{if(on)toggle(true)},[on]);
 const matches=term?plans(w?.metadata??{}).filter(p=>[p.title,p.note,...p.steps.map(s=>s.title)].some(t=>t.toLowerCase().includes(term))):[];
 if(!w||(!match&&!rows.length&&!matches.length&&!on))return null;
 const c=view.theme.colors,v=palette(c),visible=!!term||(expanded??(on||first));
 return <View style={{marginTop:2,gap:2}}>
  <View style={{flexDirection:"row",alignItems:"center"}}>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("打开文件夹 ","Open folder ")+title} accessibilityState={{selected:on}} style={{flex:1,flexDirection:"row",gap:9,alignItems:"center",padding:9}} onPress={()=>{
    remember(refValue);toggle(true);
    if(rows.length||!openFolderPage(refValue,"new"))view.navigation.openWorkspace(refValue);
   }}>
    <Icon name={on?"FolderOpen":"Folder"} size={16} color={on?v.emphasis:c.foregroundMuted}/>
    <Text numberOfLines={1} style={{flex:1,fontSize:view.theme.fontSize?.base??14,fontWeight:"500",color:v.ink}}>{title}</Text>
    <Text style={{color:c.foregroundMuted,fontSize:uiSize(view.theme,12)}}>{rows.length}</Text>
   </Pressable>
   {!!w.pinnedAt&&<Icon name="Pin" size={13} color={v.emphasis}/>}
   <Pressable accessibilityRole="button" accessibilityLabel={tr("管理 ","Manage ")+title} accessibilityState={{expanded:actions}} onPress={()=>manage(!actions)} style={{padding:8}}><Icon name="Ellipsis" size={16} color={c.foregroundMuted}/></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("展开或收起 ","Expand or collapse ")+title} accessibilityState={{expanded:visible}} onPress={()=>toggle(!visible)} style={{padding:8}}><Icon name={visible?"ChevronDown":"ChevronRight"} size={15} color={c.foregroundMuted}/></Pressable>
  </View>
  {actions&&<FolderActions theme={view.theme} folder={refValue} close={()=>manage(false)}/>}
  {visible&&<View style={{borderLeftWidth:1,borderColor:v.line,marginLeft:12,paddingLeft:6,gap:2}}>
   {!!term&&on&&!!w.directory&&<Pressable accessibilityRole="button" onPress={()=>{
     rememberSearch({page:7,host:refValue.hostId,workspace:refValue.id,directory:w.directory!,query:term.slice(0,100),paths:[]});
     openFolderPage(refValue,"files");
   }} style={{padding:10}}><Text style={{color:c.foreground,fontSize:uiSize(view.theme,14)}}>{tr("搜索文件内容","Search file contents")} →</Text></Pressable>}
   {matches.map(p=><Pressable key={p.id} accessibilityRole="button" style={{padding:10}} onPress={()=>openFolderPage(refValue,"pending")}>
    <Text numberOfLines={1} style={{color:c.foreground,fontSize:uiSize(view.theme,14)}}>{tr("任务 · ","Task · ")+p.title}</Text>
   </Pressable>)}
   {!term&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:4,marginVertical:2}}>
    {([["files",tr("资料库","Library"),"Files"],["pending",tr("任务","Tasks"),"ListChecks"]] as const).map(([id,label,icon])=>
     <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:on&&section===id}} accessibilityLabel={title+" · "+label} onPress={()=>{forget(refValue.hostId);openFolderPage(refValue,id)}} style={({pressed})=>({minHeight:view.layout.compact?44:32,paddingHorizontal:8,paddingVertical:4,borderRadius:8,flexDirection:"row",alignItems:"center",gap:6,backgroundColor:pressed||(on&&section===id)?v.soft:"transparent"})}>
      <Icon name={icon} size={14} color={v.emphasis}/><Text style={{fontSize:uiSize(view.theme,13),color:v.ink}}>{label}</Text>
     </Pressable>)}
   </View>}
   {rows.slice(0,more?rows.length:6).map(a=><Thread key={a.key} view={view} agent={a}/>)}
   {!term&&!rows.length&&<Text style={{color:c.foregroundMuted,fontSize:uiSize(view.theme,13),padding:9}}>{tr("还没有对话","No chats yet")}</Text>}
   {rows.length>6&&<Pressable accessibilityRole="button" onPress={()=>show(!more)} style={{padding:9}}><Text style={{color:v.emphasis,fontSize:uiSize(view.theme,13)}}>{more?tr("收起","Collapse"):tr("更多对话","More chats")}</Text></Pressable>}
  </View>}
 </View>
}
export function Conversations(view:ViewProps){
 const [q,search]=useState(""),c=view.theme.colors,active=view.active.workspace;
 const [favorites,filter]=useState(false);
 const spaces=useWorkspaces({where:w=>!w.background&&!w.archivingAt,orderBy:folderOrder});
 const shown=useWorkspaces({where:w=>!w.background&&!w.archivingAt&&(!favorites||readFlag(w.metadata["paseo-folio"])===true),orderBy:folderOrder});
 useEffect(()=>{if(active)remember(active)},[active?.key]);

 if(!spaces.length)return null;
 return <View style={{flex:1,paddingHorizontal:10}}>
  <View style={{flexDirection:"row",alignItems:"center",gap:9,minHeight:view.layout.compact?44:32,paddingHorizontal:11,borderRadius:8,backgroundColor:c.surface0,borderWidth:1,borderColor:c.border,marginVertical:5}}>
   <Icon name="Search" size={15} color={c.foregroundMuted}/>
   <TextInput accessibilityLabel={tr("搜索对话、任务和文件","Search chats, tasks and files")} placeholder={tr("搜索对话、任务和文件","Search chats, tasks and files")} value={q} onChangeText={search} placeholderTextColor={c.foregroundMuted} style={{minHeight:view.layout.compact?44:32,minWidth:0,flex:1,fontSize:uiSize(view.theme,13),color:c.foreground,paddingVertical:5}}/>
   {!!q&&<Pressable accessibilityRole="button" accessibilityLabel={tr("清空搜索","Clear search")} style={{padding:10}} onPress={()=>search("")}><Icon name="X" size={16} color={c.foregroundMuted}/></Pressable>}
  </View>
  <View style={{flexDirection:"row",alignItems:"center",marginLeft:8,minHeight:view.layout.compact?44:32}}>
   <Text style={{flex:1,fontSize:view.theme.fontSize?.sm??12,fontWeight:"500",color:c.foregroundMuted}}>{tr("文件夹","Folders")}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel={favorites?tr("显示全部","Show all"):tr("只看收藏","Favorites only")} accessibilityState={{selected:favorites}} onPress={()=>filter(!favorites)}
    style={{paddingHorizontal:10,minHeight:view.layout.compact?44:32,justifyContent:"center"}}>
    <Text style={{fontSize:uiSize(view.theme,13),color:favorites?palette(c).emphasis:c.foregroundMuted}}>{favorites?tr("显示全部","Show all"):tr("只看收藏","Favorites only")}</Text>
   </Pressable>
  </View>
  {!shown.length&&<Text style={{padding:10,fontSize:uiSize(view.theme,13),color:c.foregroundMuted}}>{tr("在文件夹菜单中添加收藏。","Add favorites from a folder’s menu.")}</Text>}
  <ScrollView>{shown.map((w,i)=><FolderThreads key={w.key} view={view} refValue={w} term={q.trim().toLowerCase()} first={!i}/>)}</ScrollView>
 </View>
}
