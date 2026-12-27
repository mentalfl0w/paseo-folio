import {workspaceLabel} from "./folder-order";
import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import {usePaseo,useWorkspace,type WorkspaceRef,type PluginHostProps} from "@getpaseo/plugin/client";
import {Modal,TextInput,ScrollView,Icon} from "@getpaseo/plugin/client/ui";
import {noteKey,recallKey,modelKey,modelSchema,workspaceNote} from "../shared/recall";
import {tr} from "./lang";
import {uiSize} from "./visual";

export function WorkspacePrefs({theme,folder,close}:{theme:PluginHostProps["theme"];folder:WorkspaceRef;close:()=>void}){
 const api=usePaseo(),w=useWorkspace(folder),meta=w?.metadata;
 const [value,set]=useState(()=>workspaceNote(meta)),[enabled,toggle]=useState(meta?.[recallKey]===true);
 const [clear,reset]=useState(false),[busy,wait]=useState(false),[error,fail]=useState(false);
 const model=modelSchema.safeParse(meta?.[modelKey]).data;
 const c=theme.colors,body={color:c.foreground,fontSize:uiSize(theme,14)},muted={color:c.foregroundMuted,fontSize:uiSize(theme,13)};
 async function save(){
  if(busy||!w)return;
  wait(true);
  try{
   await api.workspaces.ref(folder).setMetadata({[noteKey]:value.trim()||null,[recallKey]:enabled||null,...(clear?{[modelKey]:null}:{})});
   close();
  }catch{fail(true);wait(false)}
 }
 const label=tr("工作区说明","Workspace instructions");
 return <Modal open title={tr("工作区偏好","Workspace preferences")} onOpenChange={open=>{if(!open&&!busy)close()}}>
  <Modal.Content>
   <ScrollView style={{maxHeight:460}} contentContainerStyle={{gap:12,padding:4}} keyboardShouldPersistTaps="handled">
    <Text style={{...body,fontWeight:"600"}}>{workspaceLabel(w)}</Text>
    <Text style={body}>{label}</Text>
    <TextInput multiline maxLength={2000} accessibilityLabel={label} value={value} onChangeText={set}
     style={{...body,minHeight:105,borderWidth:1,borderColor:c.border,borderRadius:9,padding:10,textAlignVertical:"top"}}/>
    <Text style={muted}>{tr("从首页发起新对话时随消息发送，可单次移除。请勿填写密钥。","Sent with new chats from Home. Remove for one draft if needed. Avoid secrets.")}</Text>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:enabled}} onPress={()=>toggle(!enabled)} style={{minHeight:44,flexDirection:"row",alignItems:"center",gap:9}}>
     <Icon name={enabled?"SquareCheck":"Square"} size={19} color={c.foreground}/>
     <Text style={{...body,flex:1}}>{tr("允许助手检索本工作区的历史对话","Allow agents to search chats in this workspace")}</Text>
    </Pressable>
    <Text style={muted}>{tr("支持工具的新会话可将匹配片段发给模型服务商。关闭后仍可手动引用。","New tool-enabled chats may send matching excerpts to your model provider. Manual quotes work even when off.")}</Text>
    <Text style={muted}>{tr("默认模型 · ","Default model · ")}{model&&!clear?model.provider+" / "+model.model:tr("跟随全局设置","Use global default")}</Text>
    {model&&<Pressable accessibilityRole="button" style={{minHeight:44,justifyContent:"center"}} onPress={()=>reset(!clear)}><Text style={body}>{clear?tr("撤销重置","Undo reset"):tr("恢复全局默认","Reset to global default")}</Text></Pressable>}
    {error&&<Text accessibilityRole="alert" style={body}>{tr("保存失败，请重试。","Could not save. Try again.")}</Text>}
   </ScrollView>
   <View style={{flexDirection:"row",justifyContent:"flex-end",gap:10,paddingTop:10}}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={{padding:13}}><Text style={body}>{tr("取消","Cancel")}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy||!w} onPress={()=>void save()} style={{backgroundColor:c.foreground,padding:13,borderRadius:10}}><Text style={{...body,color:c.surface0}}>{tr("保存","Save")}</Text></Pressable>
   </View>
  </Modal.Content>
 </Modal>;
}
