import {stageQuery,bindHistoryNavigation} from "./recall";
import {readerLabels} from "./web-chrome";
import {readerId} from "./reader-target";
import {plans} from "../shared/plan";
import {remember as rememberSearch} from "./browse-state";
import {tr} from "./lang";
import {uiSize} from "./visual";
import {readFlag,FolderActions,Switcher,AddFolder} from "./folder-controls";
import {folderOrder,workspaceLabel} from "./folder-order";
import React,{useState,useEffect,useSyncExternalStore} from "react";
import {View,Text,Pressable} from "react-native";
import {chatTabs} from "./passage";
import {useWorkspaceLayout,useAgents,useAgent,useWorkspace,useWorkspaces,type WorkspaceRef,type AgentRef,type PluginSidebarItemProps,type PluginSidebarViewProps} from "@getpaseo/plugin/client";
import {Icon,SidebarRow,Modal,ScrollView,TextInput} from "@getpaseo/plugin/client/ui";
import {forget} from "./browse-state";
import {palette} from "./visual";
import {folioIcon} from "./brand";

const launchers=new Map<string,PluginSidebarItemProps["openScreen"]>();
const page=new Map<string,string>();
const current=new Map<string,string>(),listeners=new Set<()=>void>();
let activeHost:string|undefined;
function remember(ref:Pick<WorkspaceRef,"hostId"|"id">){
 if(activeHost===ref.hostId&&current.get(ref.hostId)===ref.id)return;
 activeHost=ref.hostId;
 current.set(ref.hostId,ref.id);
 listeners.forEach(fn=>fn());
}
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
export function useCurrentWorkspace(hostId:string){
 return useSyncExternalStore(subscribe,()=>current.get(hostId));
}
function openFolderPage(ref:WorkspaceRef,section:"files"|"pending"|"new"|"chats"|"folders"){
 const open=launchers.get(ref.hostId);
 if(!open)return false;

 remember(ref);
 open({screenId:"home",params:{section,folder:ref.id,focusId:String(Date.now())}});
 return true;
}
export function useOfficeSection(host:string,section:string){
 useEffect(()=>{
  if(!section)return;
  page.set(host,section);
  listeners.forEach(fn=>fn());
  return ()=>{page.delete(host);listeners.forEach(fn=>fn())};
 },[host,section]);
}
export function Commands({theme,host,openScreen,currentScreen}:PluginSidebarItemProps){
 useEffect(()=>{
  launchers.set(host.id,openScreen);
  return ()=>{if(launchers.get(host.id)===openScreen)launchers.delete(host.id)};
 },[host.id,openScreen]);
 const c=theme.colors;
 const [menu,show]=useState<"switch"|"add"|"">("");
 const spaces=useWorkspaces({hosts:[host.id],orderBy:folderOrder,where:w=>!w.background&&!w.archivingAt});
 const last=useCurrentWorkspace(host.id);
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
 return <View testID="folio-navigation" style={{paddingHorizontal:8,paddingVertical:6,gap:6}}>
  <SidebarRow id="switch-folder" icon={folioIcon} label={w?tr("切换工作区","Switch workspace"):tr("选择工作区","Choose workspace")}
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
function ChatRow({view,title,restore=false,selected=false,status="",open}:{view:ViewProps;title:string;restore?:boolean;selected?:boolean;status?:string;open:()=>void}){
 const [full,show]=useState(false);
 const c=view.theme.colors,base=view.theme.fontSize?.base??14;
 const name=title.trim()||tr("新对话","New chat");
 // Shorten Folio-generated prompts for display only. Search and accessibility retain the full title.
 const display=name.split(/\s+(?:下一步：|Next step: )(?=.+(?:只处理本次指定的内容，保留原件|Work only on this step\. Keep the original))/u,1)[0];
 const verb=restore?tr("恢复对话","Restore chat"):tr("继续对话","Resume chat");
 return <>
  <Pressable accessibilityRole="button" accessibilityState={{selected}} accessibilityLabel={verb+" "+name}
    accessibilityHint={tr("长按查看完整标题","Long press for the full title")} onPress={open} onLongPress={()=>show(true)}
    ref={node=>{if(node&&"setAttribute" in node&&typeof node.setAttribute==="function")node.setAttribute("title",name)}}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",backgroundColor:selected?c.surface0:pressed?c.surface2:"transparent",
     borderRadius:8,minHeight:view.layout.compact?48:44,paddingVertical:8,paddingHorizontal:10,gap:8})}>
   <View style={{flex:1,minWidth:0,gap:4}}>
    <Text numberOfLines={base>=18?3:2} style={{fontSize:base,lineHeight:Math.ceil(base*1.48),color:c.foreground,fontWeight:selected?"600":"400"}}>{display}</Text>
    {!!status&&<Text style={{fontSize:uiSize(view.theme,13),color:c.foregroundMuted}}>{status}</Text>}
   </View>
   {restore&&<Icon name="History" color={c.foregroundMuted} size={15}/>}
  </Pressable>
  {full&&<Modal title={tr("对话标题","Chat title")} open onOpenChange={show}><Modal.Content>
   <Text selectable style={{fontSize:base,lineHeight:Math.ceil(base*1.55),color:c.foreground}}>{name}</Text>
   <Pressable accessibilityRole="button" onPress={()=>{show(false);open()}} style={{minHeight:44,alignItems:"center",justifyContent:"center",backgroundColor:c.surface2,borderRadius:8}}>
    <Text style={{fontSize:base,color:c.foreground}}>{verb}</Text>
   </Pressable>
  </Modal.Content></Modal>}
 </>;
}
function Thread({view,agent}:{view:ViewProps;agent:AgentRef}){
 const a=useAgent(agent);
 const currentId=useSyncExternalStore(subscribe,()=>current.get(agent.hostId));
 const screen=useSyncExternalStore(subscribe,()=>page.get(agent.hostId));
 if(!a)return null;
 const on=!screen&&view.active.agent?.key===agent.key&&a.workspace.id===currentId;
 const status=a.attentionReason==="permission"?tr("待确认","Needs approval"):a.status==="running"?tr("处理中","Working"):a.status==="error"?tr("未完成","Incomplete"):"";
 return <ChatRow view={view} title={a.title||""} selected={on} status={status}
   open={()=>{remember(a.workspace);view.navigation.openAgent(agent);if(view.layout.compact)view.dismiss()}}/>;
}
function FolderThreads({view,refValue,term,first}:{view:ViewProps;refValue:WorkspaceRef;term:string;first:boolean}){
 const chosen=useSyncExternalStore(subscribe,()=>current.get(refValue.hostId));

 const recent=useSyncExternalStore(subscribe,()=>activeHost);
 const w=useWorkspace(refValue),on=recent&&recent!==refValue.hostId?false:chosen?chosen===refValue.id:view.active.workspace?.key===refValue.key;
 const section=useSyncExternalStore(subscribe,()=>page.get(refValue.hostId));
 const [actions,manage]=useState(false);
 const [expanded,toggle]=useState<boolean>(),[more,show]=useState(false);
 const title=workspaceLabel(w)||tr("文件夹","Folders"),match=title.toLowerCase().includes(term);
 const layout=useWorkspaceLayout(refValue.id);
 const tabs=useWorkspaceLayout(refValue.id,s=>s.tabs);
 const focused=useWorkspaceLayout(refValue.id,s=>s.focusedTabId);
 const activeSpace=view.active.workspace?.key===refValue.key;
 useEffect(()=>{
  if(activeSpace)return readerLabels(tabs.flatMap(t=>t.panelId===readerId&&typeof t.params.path==="string"?[t.params.path]:[]));
 },[activeSpace,tabs,focused,section]);
 const rows=useAgents({where:a=>a.workspace.key===refValue.key&&!a.background&&a.status!=="closed"&&(match||!!a.title?.toLowerCase().includes(term)),orderBy:["lastActivityAt","desc"]});
 useEffect(()=>{if(on)toggle(true)},[on]);
 const matches=term?plans(w?.metadata??{}).filter(p=>[p.title,p.note,...p.steps.map(s=>s.title)].some(t=>t.toLowerCase().includes(term))):[];
 // Paseo can restore a tab before its provider has resumed the session.
 const known=new Set(rows.map(r=>r.id));
 const restored=chatTabs(layout.get(),true).filter(t=>{
   if(known.has(t.id)||(!match&&!t.title?.toLowerCase().includes(term)))return false;
   known.add(t.id);return true;
 });
 const chats=[...rows.map(agent=>({agent,tab:undefined})),...restored.map(tab=>({agent:undefined,tab}))];
 const active=chats.findIndex(({agent,tab})=>agent?agent.key===view.active.agent?.key:tab?.tabId===focused);
 const total=chats.length;
 const shown=more||total<=6?chats:active>=6?chats.slice(0,5).concat(chats[active]):chats.slice(0,6);
 if(!w||(!match&&!total&&!matches.length&&!on))return null;
 const c=view.theme.colors,v=palette(c),visible=!!term||(expanded??(on||first));
 return <View style={{marginTop:6,gap:3}}>
  <View style={{flexDirection:"row",alignItems:"center"}}>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("打开工作区 ","Open workspace ")+title} accessibilityState={{selected:on}} style={{flex:1,flexDirection:"row",gap:9,alignItems:"center",padding:9}} onPress={()=>{
    remember(refValue);toggle(true);
    view.navigation.openWorkspace(refValue);
    if(view.layout.compact)view.dismiss();
   }}>
    <Icon name={on?"FolderOpen":"Folder"} size={16} color={on?v.emphasis:c.foregroundMuted}/>
    <Text numberOfLines={2} style={{flex:1,fontSize:view.theme.fontSize?.base??14,fontWeight:on?"600":"500",color:v.ink}}>{title}</Text>

   </Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("新对话 · ","New chat · ")+title} style={{padding:9}} onPress={()=>{toggle(true);openFolderPage(refValue,"new");if(view.layout.compact)view.dismiss()}}>
    <Icon name="Plus" size={16} color={c.foregroundMuted}/>
   </Pressable>
   {!!w.pinnedAt&&<Icon name="Pin" size={13} color={v.emphasis}/>}
   <Pressable accessibilityRole="button" accessibilityLabel={tr("管理 ","Manage ")+title} accessibilityState={{expanded:actions}} onPress={()=>manage(!actions)} style={{padding:8}}><Icon name="Ellipsis" size={16} color={c.foregroundMuted}/></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("展开或收起 ","Expand or collapse ")+title} accessibilityState={{expanded:visible}} onPress={()=>toggle(!visible)} style={{padding:8}}><Icon name={visible?"ChevronDown":"ChevronRight"} size={15} color={c.foregroundMuted}/></Pressable>
  </View>
  {actions&&<FolderActions theme={view.theme} folder={refValue} close={()=>manage(false)}/>}
  {visible&&<View style={{borderLeftWidth:1,borderColor:v.line,marginLeft:16,paddingLeft:6,gap:2}}>
   {!!term&&on&&!!w.directory&&<Pressable accessibilityRole="button" accessibilityLabel={tr("搜索对话正文","Search chat messages")} onPress={()=>{
     stageQuery(refValue.hostId,refValue.id,term);
     openFolderPage(refValue,"new");if(view.layout.compact)view.dismiss();
   }} style={{padding:10,minHeight:44,justifyContent:"center"}}><Text style={{color:c.foreground,fontSize:uiSize(view.theme,14)}}>{tr("搜索对话正文","Search chat messages")} →</Text></Pressable>}
   {!!term&&on&&!!w.directory&&<Pressable accessibilityRole="button" onPress={()=>{
     rememberSearch({page:7,host:refValue.hostId,workspace:refValue.id,directory:w.directory!,query:term.slice(0,100),paths:[]});
     openFolderPage(refValue,"files");
   }} style={{padding:10}}><Text style={{color:c.foreground,fontSize:uiSize(view.theme,14)}}>{tr("搜索文件内容","Search file contents")} →</Text></Pressable>}
   {matches.map(p=><Pressable key={p.id} accessibilityRole="button" style={{padding:10}} onPress={()=>openFolderPage(refValue,"pending")}>
    <Text numberOfLines={1} style={{color:c.foreground,fontSize:uiSize(view.theme,14)}}>{tr("任务 · ","Task · ")+p.title}</Text>
   </Pressable>)}
   {shown.map(({agent,tab})=>agent?<Thread key={agent.key} view={view} agent={agent}/>:
    <ChatRow key={tab.tabId} view={view} title={tab.title??""} restore selected={!section&&activeSpace&&tab.tabId===focused}
     open={()=>{remember(refValue);layout.focus(tab.tabId);view.navigation.openWorkspace(refValue);if(view.layout.compact)view.dismiss()}}/>)}
   {total>6&&<Pressable accessibilityRole="button" onPress={()=>show(!more)} style={{padding:9}}><Text style={{color:v.emphasis,fontSize:uiSize(view.theme,13)}}>{more?tr("收起","Collapse"):tr("更多对话","More chats")}</Text></Pressable>}
  </View>}
 </View>
}
function WorkspaceTools({view,spaces}:{view:ViewProps;spaces:readonly WorkspaceRef[]}){
 const recent=useSyncExternalStore(subscribe,()=>activeHost);
 const host=spaces.some(w=>w.hostId===recent)?recent!:view.active.workspace?.hostId??spaces[0]?.hostId;
 const chosen=useSyncExternalStore(subscribe,()=>current.get(host));
 const ref=spaces.find(w=>w.hostId===host&&w.id===(chosen??view.active.workspace?.id))??(spaces.length===1?spaces[0]:undefined);
 const w=useWorkspace(ref??"");
 const section=useSyncExternalStore(subscribe,()=>page.get(host));
 if(!ref||!w?.directory)return null;
 const c=view.theme.colors,title=workspaceLabel(w);
 return <View style={{paddingVertical:8,gap:2,borderBottomWidth:1,borderColor:c.border,marginBottom:4}}>
  {spaces.some(s=>s.hostId!==ref.hostId)&&<Text numberOfLines={1} style={{marginHorizontal:10,fontSize:uiSize(view.theme,13),color:c.foregroundMuted}}>{title}</Text>}
  {([["files",tr("文件","Files"),"Files"],["chats",tr("对话","Chats"),"MessagesSquare"],["pending",tr("任务","Tasks"),"ListChecks"]] as const).map(([id,label,icon])=>
   <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:section===id}} accessibilityLabel={title+" · "+label} onPress={()=>{
    forget(ref.hostId);
    openFolderPage(ref,id);
    if(view.layout.compact)view.dismiss();
   }} style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:10,minHeight:view.layout.compact?46:42,padding:9,borderRadius:8,backgroundColor:section===id?c.surface0:pressed?c.surface1:"transparent"})}>
    <Icon name={icon} size={16} color={section===id?c.foreground:c.foregroundMuted}/>
    <Text style={{flex:1,fontWeight:section===id?"600":"400",fontSize:view.theme.fontSize?.base??14,color:c.foreground}}>{label}</Text>
   </Pressable>)}
 </View>
}
export function Conversations(view:ViewProps){
 useEffect(()=>bindHistoryNavigation(view.navigation),[view.navigation]);
 const [q,search]=useState(""),c=view.theme.colors,active=view.active.workspace;
 const recentHost=useSyncExternalStore(subscribe,()=>activeHost);
 const [favorites,filter]=useState(false);
 const spaces=useWorkspaces({where:w=>!w.background&&!w.archivingAt,orderBy:folderOrder});
 const shown=useWorkspaces({where:w=>!w.background&&!w.archivingAt&&(!favorites||readFlag(w.metadata["paseo-folio"])===true),orderBy:folderOrder});
 useEffect(()=>{if(active)remember(active)},[active?.key]);

 if(!spaces.length)return null;
 return <View style={{flex:1,paddingHorizontal:10}}>
  <View style={{flexDirection:"row",alignItems:"center",gap:9,minHeight:view.layout.compact?46:38,paddingHorizontal:11,borderRadius:8,backgroundColor:c.surface0,borderWidth:1,borderColor:c.border,marginVertical:5}}>
   <Icon name="Search" size={15} color={c.foregroundMuted}/>
   <TextInput accessibilityLabel={tr("搜索对话、任务和文件","Search chats, tasks and files")} placeholder={tr("搜索对话、任务和文件","Search chats, tasks and files")} value={q} onChangeText={search} placeholderTextColor={c.foregroundMuted} style={{minHeight:view.layout.compact?46:38,minWidth:0,flex:1,fontSize:uiSize(view.theme,13),color:c.foreground,paddingVertical:5}}/>
   {!!q&&<Pressable accessibilityRole="button" accessibilityLabel={tr("清空搜索","Clear search")} style={{padding:10}} onPress={()=>search("")}><Icon name="X" size={16} color={c.foregroundMuted}/></Pressable>}
  </View>
  <ScrollView contentContainerStyle={{paddingBottom:24}}>
  {!q.trim()&&<WorkspaceTools view={view} spaces={spaces}/>}
  <View style={{flexDirection:"row",alignItems:"center",marginLeft:8,minHeight:view.layout.compact?46:38}}>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("所有工作区","All workspaces")} style={{flex:1,flexDirection:"row",alignItems:"center",gap:6,minHeight:44}}
    onPress={()=>{
     const ref=spaces.find(w=>w.hostId===recentHost)??active??spaces[0];
     launchers.get(ref.hostId)?.({screenId:"home",params:{section:"folders",focusId:String(Date.now())}});
     if(view.layout.compact)view.dismiss();
    }}>
    <Text style={{fontSize:view.theme.fontSize?.sm??12,fontWeight:"500",color:c.foregroundMuted}}>{tr("工作区","Workspaces")}</Text>
    <Icon name="ChevronRight" color={c.foregroundMuted} size={14}/>
   </Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={favorites?tr("显示全部","Show all"):tr("只看收藏","Favorites only")} accessibilityState={{selected:favorites}} onPress={()=>filter(!favorites)}
    style={{paddingHorizontal:10,minHeight:view.layout.compact?46:38,justifyContent:"center"}}>
    <Text style={{fontSize:uiSize(view.theme,13),color:favorites?palette(c).emphasis:c.foregroundMuted}}>{favorites?tr("显示全部","Show all"):tr("只看收藏","Favorites only")}</Text>
   </Pressable>
  </View>
  {!shown.length&&<Text style={{padding:10,fontSize:uiSize(view.theme,13),color:c.foregroundMuted}}>{tr("在文件夹菜单中添加收藏。","Add favorites from a folder’s menu.")}</Text>}
  {shown.map((w,i)=><FolderThreads key={w.key} view={view} refValue={w} term={q.trim().toLowerCase()} first={!i}/>)}</ScrollView>
 </View>
}
