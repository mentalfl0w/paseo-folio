import {tr} from "./lang";
import {uiSize} from "./visual";
import React from "react";
import {useRpc,type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {View,Text,Pressable,ScrollView} from "react-native";
import {Icon} from "@getpaseo/plugin/client/ui";
import {locateRpc} from "../shared/locate";
import {palette} from "./visual";
import type {citations} from "../shared/citations";
export function SourceStrip({workspaceId,theme,refData,close}:Pick<PluginFilePanelProps,"workspaceId"|"theme">&{refData:ReturnType<typeof citations>[number];close:()=>void}){
 const locate=useRpc(locateRpc),c=theme.colors,v=palette(c);
 const [items,set]=React.useState<Awaited<ReturnType<typeof locate>>>();
 React.useEffect(()=>{
  let live=true;
  locate({workspace:workspaceId,path:refData.path,locations:refData.locations}).then(x=>{if(live)set(x)}).catch(()=>{if(live)set([])});
  return ()=>{live=false};
 },[workspaceId,refData]);
 return <View style={{borderTopWidth:1,borderColor:v.line,padding:18,gap:14,backgroundColor:c.surface0}}>
  <View style={{flexDirection:"row",alignItems:"center",gap:9}}>
   <Icon name="BookOpen" size={18} color={v.emphasis}/>
   <Text style={{fontSize:uiSize(theme,15),fontWeight:"600",color:v.ink,flex:1}}>{refData.path}</Text>
   <Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{tr("当前文件","Current file")}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("关闭引用","Close quote")} onPress={close} style={{padding:6}}><Icon name="X" size={16} color={v.ink}/></Pressable>
  </View>
  {items?.length?<ScrollView style={{maxHeight:160}} contentContainerStyle={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
   {items.map(item=><View key={item.location} style={{flexGrow:1,backgroundColor:v.soft,padding:13,borderRadius:10,gap:5,maxWidth:"100%"}}>
    <Text style={{color:v.emphasis,fontSize:uiSize(theme,12)}}>{item.location}</Text>
    <Text selectable style={{fontSize:uiSize(theme,refData.path.endsWith(".xlsx")?21:15),color:v.ink,fontWeight:"500"}}>{item.text||tr("（空白）","(empty)")}</Text>
   </View>)}
  </ScrollView>:<Text style={{color:c.foregroundMuted}}>{items?tr("无法核对这个范围，请打开原文件确认。","Check this range in the original file."):tr("正在核对原文…","Checking source…")}</Text>}
 </View>;
}
