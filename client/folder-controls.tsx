import {WorkspacePrefs} from "./workspace-prefs";
import {workspaceLabel} from "./folder-order";
import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import React,{useState,useRef} from "react";
import {View,Text,Pressable,TextInput,ScrollView} from "react-native";
import {usePaseo,useWorkspace,type WorkspaceRef,type PluginHostProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {palette} from "./visual";
import {folderTitle} from "./folder-order";
import {browseFolders} from "./web-chrome";

export function readFlag(value: unknown) {
  if (value == null) return false;
  if (
    typeof value === "object" &&
    "version" in value &&
    value.version === 1 &&
    "enabled" in value &&
    typeof value.enabled === "boolean"
  )
    return value.enabled;
  return null;
}
type Theme=PluginHostProps["theme"];
export function FolderActions({folder,theme,close}:{folder:WorkspaceRef;theme:Theme;close:()=>void}){
 const api=usePaseo(),w=useWorkspace(folder),c=theme.colors,v=palette(c);
 const [prefs,configure]=useState(false);
 const [editing,edit]=useState(false),[value,set]=useState(w?.title||w?.name||"");
 const [error,fail]=useState(""),[busy,wait]=useState(false);
 if(!w)return null;
 if(prefs)return <WorkspacePrefs theme={theme} folder={folder} close={close}/>;
 const pinned=!!w.pinnedAt, favorite=readFlag(w.metadata["paseo-folio"]);
 async function run(action:"pin"|"name"|"reset"|"favorite"){
  if(busy)return;
  const title=folderTitle(value);
  if(action==="name"&&!title){fail(tr("请输入 1 到 80 个字符。","Enter 1–80 characters."));return}
  wait(true);
  try{
   const handle=api.workspaces.ref(folder);
   if(action==="pin")await handle.setPinned(!pinned);
   else if(action==="favorite"){
    if(favorite===null)return;
    await handle.setMetadata({"paseo-folio":favorite?null:{version:1,enabled:true,outputRelativePath:"outputs"}});
   }else await handle.setTitle(action==="reset"?null:title);
   close();
  }catch{fail(tr("没有保存成功，请检查连接后重试。","Save failed. Check your connection."))}
  finally{wait(false)}
 }
 function option(label:string,fn:()=>void,primary=false){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={fn}
   style={{minHeight:44,justifyContent:"center",paddingHorizontal:10,paddingVertical:8,borderRadius:8,backgroundColor:primary?v.accent:v.canvas}}>
   <Text style={{color:primary?v.onAccent:v.ink,fontSize:uiSize(theme,13)}}>{label}</Text></Pressable>
 }
 return <View style={{padding:12,gap:9,backgroundColor:c.surface0,borderRadius:12,borderColor:v.line,borderWidth:1}}>
  {editing&&<>
   <Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{tr("仅更改显示名称，原文件夹不会移动。","Changes the display name only. The folder stays in place.")}</Text>
   <TextInput autoFocus selectTextOnFocus accessibilityLabel={tr("文件夹显示名称","Folder display name")} value={value} onChangeText={set} maxLength={80}
    onSubmitEditing={()=>void run("name")} style={{borderWidth:1,borderColor:v.line,borderRadius:7,padding:9,fontSize:uiSize(theme,14),color:v.ink}}/>
  </>}
  <Text selectable numberOfLines={3} style={{fontSize:uiSize(theme,12),lineHeight:leading(theme,17),color:c.foregroundMuted}}>{w.directory}</Text>
  <View style={{flexDirection:"row",gap:5,flexWrap:"wrap"}}>
   {editing?<>{option(tr("保存","Save"),()=>void run("name"),true)}{w.title&&option(tr("恢复原名","Restore original name"),()=>void run("reset"))}{option(tr("取消","Cancel"),close)}</>:
    <>{option(tr("工作区偏好","Workspace preferences"),()=>configure(true))}{favorite!==null&&option(favorite?tr("取消收藏","Remove favorite"):tr("收藏文件夹","Favorite folder"),()=>void run("favorite"))}
    {option(pinned?tr("取消置顶","Unpin"):tr("置顶","Pin"),()=>void run("pin"))}{option(tr("重命名","Rename"),()=>edit(true))}</>}
  </View>
  {!!error&&<Text accessibilityRole="alert" style={{color:c.foreground}}>{error}</Text>}
 </View>
}

function Choice({folder,choose,theme,selected}:{folder:WorkspaceRef;choose:()=>void;theme:Theme;selected:boolean}){
 const w=useWorkspace(folder),c=theme.colors,v=palette(c);
 if(!w)return null;
 const title=workspaceLabel(w);
 return <Pressable accessibilityRole="button" accessibilityLabel={tr("切换至 ","Switch to ")+title} onPress={choose}
  style={{backgroundColor:selected?v.soft:"transparent",flexDirection:"row",alignItems:"center",padding:9,borderRadius:9,gap:9}}>
  <Icon name={w.pinnedAt?"Pin":"Folder"} color={v.emphasis} size={16}/>
  <View style={{flex:1,gap:4}}><Text numberOfLines={1} style={{fontSize:uiSize(theme,14),color:v.ink}}>{title}</Text>
   <Text numberOfLines={1} ellipsizeMode="head" style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{w.directory}</Text></View>
  {selected&&<Icon name="Check" size={15} color={v.emphasis}/>}
 </Pressable>
}
export function Switcher({spaces,current,theme,select,add}:{spaces:readonly WorkspaceRef[];current?:string;theme:Theme;select:(id:string)=>void;add:()=>void}){
 const c=theme.colors,v=palette(c);
 return <View style={{padding:6,gap:4,borderRadius:12,backgroundColor:c.surface0}}>
  <ScrollView style={{maxHeight:208}}>{spaces.map(s=><Choice key={s.key} folder={s} selected={current===s.id} theme={theme} choose={()=>select(s.id)}/>)}</ScrollView>
  <Pressable accessibilityRole="button" accessibilityLabel={tr("添加文件夹","Add folder")} onPress={add} style={{padding:10,flexDirection:"row",gap:8}}>
   <Icon name="FolderPlus" size={16} color={v.emphasis}/><Text style={{fontSize:uiSize(theme,14),color:v.emphasis}}>{tr("添加文件夹","Add folder")}</Text>
  </Pressable>
 </View>
}
export function AddFolder({theme,select,cancel}:{theme:Theme;select:(id:string)=>void;cancel:()=>void}){
 const api=usePaseo(),c=theme.colors,v=palette(c),anchor=useRef<View>(null);
 const [value,set]=useState(""),[error,fail]=useState(""),[busy,wait]=useState(false);
 async function open(){
  if(!value.trim()||busy)return;
  wait(true);fail("");
  try{const w=await api.workspaces.open({cwd:value.trim()});select(w.id)}
  catch{fail(tr("无法打开，请检查文件夹路径和访问权限。","Check folder path and permissions."))}
  finally{wait(false)}
 }
 return <View ref={anchor} collapsable={false} style={{padding:14,gap:10,borderRadius:12,backgroundColor:c.surface0}}>
  <Text style={{fontSize:uiSize(theme,16),fontWeight:"600",color:v.ink}}>{tr("添加文件夹","Add folder")}</Text>
  <Text style={{fontSize:uiSize(theme,13),lineHeight:leading(theme,20),color:c.foregroundMuted}}>{tr("选择存放资料的文件夹，对话和成果会归在这里。","Choose a folder to keep files, chats and outputs together.")}</Text>
  <TextInput autoFocus placeholder={tr("粘贴已有文件夹的完整路径","Paste the full path of an existing folder")} accessibilityLabel={tr("文件夹路径","Folder path")} value={value} onChangeText={set} onSubmitEditing={()=>void open()} style={{minHeight:44,padding:9,color:v.ink,fontSize:uiSize(theme,13),borderColor:v.line,borderWidth:1,borderRadius:8}}/>
  {!!error&&<Text accessibilityRole="alert" style={{fontSize:uiSize(theme,13),color:c.foreground}}>{error}</Text>}
  <View style={{flexDirection:"row",gap:8,alignItems:"center"}}>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("浏览文件夹","Browse folders")} disabled={busy} onPress={()=>{if(browseFolders(anchor.current as unknown as HTMLElement))cancel();else fail(tr("请粘贴完整路径，或在 Paseo 中添加。","Paste a full path or add it in Paseo."))}} style={{minHeight:44,justifyContent:"center",paddingVertical:8,flex:1}}><Text style={{fontSize:uiSize(theme,13),color:v.emphasis}}>{tr("浏览文件夹","Browse folders")}</Text></Pressable>
   <Pressable accessibilityRole="button" disabled={busy} onPress={cancel} style={{minHeight:44,minWidth:44,justifyContent:"center"}}><Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tr("取消","Cancel")}</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("打开并开始","Open and start")} disabled={busy||!value.trim()} onPress={()=>void open()} style={{minHeight:44,justifyContent:"center",padding:9,borderRadius:8,opacity:value.trim()?1:.45,backgroundColor:v.accent}}><Text style={{fontSize:uiSize(theme,13),color:v.onAccent}}>{tr("打开","Open")}</Text></Pressable>
  </View>
 </View>
}
