import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import type {PluginFilePanelProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {palette} from "./visual";
export type Mode="read"|"review"|"free";
export type Switch={switchMode?:(mode:Mode)=>void};
type Kind="word"|"sheet"|"presentation";
export function EditorModes({theme,kind,mode,dirty,busy,switchMode,children}:Switch&{
 theme:PluginFilePanelProps["theme"];kind:Kind;mode:Mode;dirty?:boolean;busy?:boolean;children?:React.ReactNode;
}){
 const c=theme.colors,v=palette(c);
 const [warn,setWarn]=useState(false);
 const modes:Mode[]=kind==="presentation"?["read","free"]:["read","review","free"];
 const labels={read:kind==="word"?tr("阅读","Read"):tr("预览","Preview"),review:kind==="word"?tr("审阅","Review"):tr("编辑单元格","Edit cells"),free:tr("自由编辑","Edit")};
 return <View style={{backgroundColor:c.surface0,borderBottomWidth:1,borderColor:v.line,paddingHorizontal:12,paddingVertical:8,gap:6}}>
   <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:7}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:4}}>
     <View style={{paddingRight:5}}><Icon name={kind==="word"?"FileText":kind==="sheet"?"Table2":"Presentation"} size={18} color={v.emphasis}/></View>
     {modes.map(m=>{
       const active=m===mode;
       return <Pressable key={m} accessibilityRole="button" accessibilityState={{selected:active}}
         disabled={active||busy||!switchMode} onPress={()=>{if(dirty){setWarn(true);return}setWarn(false);switchMode?.(m)}}
         style={{minHeight:44,justifyContent:"center",paddingHorizontal:10,paddingVertical:8,borderRadius:8,backgroundColor:active?v.soft:"transparent"}}>
          <Text style={{fontSize:uiSize(theme,14),color:active?v.emphasis:c.foregroundMuted,fontWeight:active?"600":"400"}}>{labels[m]}</Text>
       </Pressable>
     })}
    </View>
    <View style={{flexGrow:1}}/>{children}
   </View>
   {warn&&dirty&&<View style={{flexDirection:"row",alignItems:"center",gap:8,backgroundColor:v.soft,padding:9,borderRadius:8}}>
     <Text accessibilityLiveRegion="polite" style={{flex:1,color:v.emphasis,fontSize:uiSize(theme,13),lineHeight:leading(theme,20)}}>{mode==="free"?tr("切换前请暂存或另存副本。","Save a draft or copy before switching."):tr("切换前请先另存副本或放弃改动。","Save a copy or discard changes first.")}</Text>
     <Pressable accessibilityRole="button" onPress={()=>setWarn(false)} style={{padding:5}}><Text style={{color:v.emphasis,fontSize:uiSize(theme,13)}}>{tr("知道了","OK")}</Text></Pressable>
   </View>}
 </View>
}
