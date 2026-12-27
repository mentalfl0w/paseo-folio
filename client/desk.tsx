import {tr} from "./lang";
import {uiSize} from "./visual";
import React,{useState,useRef,useLayoutEffect} from "react";
import {View,Text,Pressable,ScrollView,TextInput} from "react-native";
import {useWorkspaceLayout,type PluginFilePanelProps as Props} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {FileMark} from "./file-mark";
import {palette} from "./visual";
import {paneInfo} from "./desk-layout";
import {adaptPane,spotlight} from "./desk-web";
import {useDesk} from "./display";
import type {useReading} from "./reading";
type Mode="split"|"wide"|"focus";
type Input=Pick<Props,"theme"|"workspaceId"|"host"|"tab"|"layout"|"file">&{toolbar?:React.ReactNode;children:React.ReactNode;reading:ReturnType<typeof useReading>};
const transfer=new Map<string,Mode>();
const key=(p:Input,id:string)=>JSON.stringify([p.host.id,p.workspaceId,id]);
export function Desk(props:Input){
 const simple=useDesk();
 return simple&&props.layout.platform==="web"?<WebDesk {...props}/>:<>{props.toolbar}{props.children}</>;
}
function WebDesk(p:Input){
 const {workspaceId,tab,theme,file,reading}=p,c=theme.colors,v=palette(c);
 const api=useWorkspaceLayout(workspaceId),state=useWorkspaceLayout(workspaceId,s=>s);
 const {all,chat,onlyFiles,pane}=paneInfo(state,tab.id);
 const [mode,setMode]=useState<Mode>(()=>transfer.get(key(p,tab.id))||"split");
 const [open,menu]=useState(false),[query,search]=useState(""),[tabs,showTabs]=useState(false);
 const [width,size]=useState(720),[canFold,foldable]=useState(false);
 const root=useRef<View>(null),focus=mode==="focus",wide=mode==="wide";
 useLayoutEffect(()=>{
  if(!pane)return;
  const id=key(p,tab.id),next=transfer.get(id);
  if(next)setMode(next);
  transfer.delete(id);
 },[pane?.id,tab.id]);
 const dismiss=()=>{menu(false);search("")};
 useLayoutEffect(()=>{
  const el=root.current as unknown as HTMLElement;
  if(!el?.closest||!pane)return;

  const skin=adaptPane(el,onlyFiles&&!tabs,chat&&wide);
  foldable(skin.available&&chat);
  return skin.restore;
 },[pane,onlyFiles,chat,wide,tabs,tab.id]);
 useLayoutEffect(()=>{
  if(!focus||!pane)return;
  const el=root.current as unknown as HTMLElement;
  return spotlight(el,()=>setMode("split"));
 },[focus,pane?.id]);
 React.useEffect(()=>{
  if(!pane){setMode("split");dismiss()}
  return reading.onExit(()=>setMode("split"));
 },[!!pane,reading]);
 function pick(id:string){
  dismiss();if(id===tab.id)return;
  const next=key(p,id);
  if(mode!=="split"){transfer.set(next,mode);setTimeout(()=>transfer.delete(next),1800)}
  api.focus(id);
 }
 const list=all.filter(t=>t.path.toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>Number(b.id===tab.id)-Number(a.id===tab.id));
 function action(label:string,icon:"Plus"|"Minus"|"Maximize2"|"Minimize2"|"MessageSquare"|"PanelLeftClose"|"X",run:()=>void,show=false,active=false){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={({pressed})=>({minWidth:44,minHeight:44,justifyContent:"center",paddingHorizontal:9,paddingVertical:8,borderRadius:8,flexDirection:"row",gap:6,alignItems:"center",backgroundColor:active||pressed?v.soft:"transparent"})}>
   <Icon name={icon} size={20} color={active?v.emphasis:c.foreground}/>
   {show&&<Text style={{fontSize:uiSize(theme,13),color:active?v.emphasis:c.foreground}}>{label}</Text>}
  </Pressable>
 }
 return <View testID="folio-reading" ref={root} collapsable={false} onLayout={e=>size(e.nativeEvent.layout.width)} style={{flex:1,minHeight:0,backgroundColor:c.surface0}}>
  <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",paddingHorizontal:width<430?5:13,paddingVertical:8,gap:3,borderBottomWidth:1,borderColor:v.line}}>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("切换文档","Switch document")} accessibilityState={{expanded:open}} onPress={()=>open?dismiss():menu(true)}
    style={{...(width<540?{width:"100%" as const}:{flex:1}),minHeight:44,minWidth:0,flexDirection:"row",gap:8,alignItems:"center",paddingRight:6}}>
    <FileMark path={file.name} theme={theme} compact/>
    <Text numberOfLines={1} style={{fontSize:uiSize(theme,14),fontWeight:"600",color:v.ink,flexShrink:1}}>{file.name}</Text>
    {width>480&&<Text style={{fontSize:uiSize(theme,12),color:v.emphasis,backgroundColor:v.soft,paddingHorizontal:6,borderRadius:5}}>{all.length}</Text>}
    <Icon name={open?"ChevronUp":"ChevronDown"} color={c.foregroundMuted} size={15}/>
   </Pressable>
   {width>515&&<Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{file.extension==="ofd"?tr("只读 · 未验签","Read only · Signature unverified"):/^(wps|et|doc|xls|dps|ppt)$/.test(file.extension)?tr("只读","Read only"):""}</Text>}
   {p.toolbar}
   {(!p.toolbar||width>Math.max(810,60*(theme.fontSize?.base??14)))&&<>{action(tr("缩小","Zoom out"),"Minus",()=>reading.zoomBy(-10))}
   <Pressable accessibilityRole="button" style={{minHeight:44,justifyContent:"center"}} accessibilityLabel={tr("重置缩放","Reset zoom")} onPress={()=>reading.zoomBy(0)}><Text style={{fontSize:uiSize(theme,13),color:v.ink,textAlign:"center",minWidth:54}}>{reading.scale}%</Text></Pressable>
   {action(tr("放大","Zoom in"),"Plus",()=>reading.zoomBy(10))}
   <View style={{height:17,width:1,backgroundColor:v.line,marginHorizontal:4}}/>
   </>}
   {!focus&&canFold&&action(wide?tr("展开对话","Show chat"):tr("收起对话","Hide chat"),"MessageSquare",()=>setMode(wide?"split":"wide"),width>=660,wide)}
   {action(focus?tr("退出聚焦","Exit focus"):tr("聚焦阅读","Focus"),focus?"Minimize2":"Maximize2",()=>setMode(focus?"split":"focus"),width>=550,true)}
  </View>
  {open&&<View style={{position:"absolute",top:49,left:8,right:8,bottom:0,zIndex:10}}>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("关闭切换菜单","Close switcher")} onPress={dismiss} style={{position:"absolute",inset:0,backgroundColor:"#142d2512"}}/>
   <View style={{width:420,maxWidth:"100%",maxHeight:"92%",padding:12,gap:7,backgroundColor:c.surface0,borderRadius:14,borderColor:v.line,borderWidth:1,boxShadow:"0 10px 30px #123a2c20"}}>
    <TextInput autoFocus placeholder={tr("搜索已打开的文档","Search open documents")} accessibilityLabel={tr("搜索已打开的文档","Search open documents")} value={query} onChangeText={search} placeholderTextColor={c.foregroundMuted} style={{color:v.ink,fontSize:uiSize(theme,14),padding:11,backgroundColor:v.canvas,borderRadius:9}}/>
    <ScrollView style={{maxHeight:350}}>
     {!list.length&&<Text style={{padding:16,color:c.foregroundMuted}}>{tr("没有找到相关文档","No matching documents")}</Text>}
     {list.map(t=><View key={t.id} style={{flexDirection:"row",alignItems:"center",borderRadius:9,backgroundColor:t.id===tab.id?v.soft:"transparent"}}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("切换到 ","Switch to ")+t.path} onPress={()=>pick(t.id)} style={{flex:1,flexDirection:"row",alignItems:"center",gap:10,padding:9}}>
       <FileMark path={t.name} theme={theme} compact/>
       <View style={{flex:1}}><Text numberOfLines={1} style={{fontSize:uiSize(theme,14),color:v.ink}}>{t.name}{t.modified?tr(" · 未保存"," · Unsaved"):""}</Text>
       {t.path!==t.name&&<Text numberOfLines={1} style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{t.path.slice(0,-t.name.length)}</Text>}</View>
       {t.id===tab.id&&<Icon name="Check" size={15} color={v.emphasis}/>}
      </Pressable>
      {action(tr("关闭 ","Close ")+t.name,"X",()=>api.close(t.id))}
     </View>)}
    </ScrollView>
    {onlyFiles&&<Pressable accessibilityRole="button" onPress={()=>{showTabs(!tabs);dismiss()}} style={{padding:10}}><Text style={{color:v.emphasis,fontSize:uiSize(theme,13)}}>{tabs?tr("收起标签栏","Hide tabs"):tr("显示原生标签栏","Show native tabs")}</Text></Pressable>}
   </View>
  </View>}
  {p.children}
 </View>
}
