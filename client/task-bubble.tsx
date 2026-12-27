import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import {palette} from "./visual";
import {previous} from "../shared/continuation";
import React,{useState} from "react";
import {Text,View,Pressable} from "react-native";
import {Icon} from "@getpaseo/plugin/client/ui";
import type {PluginClientContext} from "@getpaseo/plugin/client";
import {z} from "zod";
import {taskMessage} from "./task-message";

export function addTaskBubble(client:PluginClientContext){
  const kind="folio-task-message";
  const renderer=client.addTimelineRenderer({
    kind,version:1,schema:z.object({raw:z.string()}),
    Component:function TaskBubble({item,theme}){
      const [expanded,toggle]=useState(false);
      const data=taskMessage(item.data.raw),c=theme.colors;
      if(!data)return <Text selectable style={{color:c.foreground}}>{item.data.raw}</Text>;
      return <View style={{alignSelf:"flex-end",maxWidth:610,gap:4,marginVertical:6,flexShrink:1}}>
        <View style={{borderRadius:palette(c).radius,borderBottomRightRadius:6,backgroundColor:palette(c).soft,paddingHorizontal:16,paddingVertical:13,gap:10}}>
          <Text selectable style={{color:c.foreground,fontSize:uiSize(theme,15),lineHeight:leading(theme,24)}}>{previous(data.text)?tr("继续生成剩余文件，保留已完成的成果。","Continue with remaining files. Preserve completed outputs."):data.text}</Text>
          <View style={{flexDirection:"row",flexWrap:"wrap",gap:7}}>
            {data.paths.map(path=>{
              const table=/\.(csv|xlsx)$/i.test(path);
              return <View key={path} style={{flexDirection:"row",alignItems:"center",gap:6,backgroundColor:c.surface0,borderRadius:8,paddingVertical:7,paddingHorizontal:9,maxWidth:"100%"}}>
                <Icon name={table?"Table2":"FileText"} size={16} color={table?"#279678":"#5284d9"}/>
                <Text style={{color:c.foreground,fontSize:uiSize(theme,13),flexShrink:1}} numberOfLines={2}>{path}</Text>
              </View>;
            })}
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>toggle(!expanded)} style={{alignSelf:"flex-end",padding:4,flexDirection:"row",alignItems:"center",gap:4}}>
          <Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{expanded?tr("收起原文","Collapse original"):tr("查看详情","View details")}</Text>
          <Icon name={expanded?"ChevronUp":"ChevronDown"} size={14} color={c.foregroundMuted}/>
        </Pressable>
        {expanded&&<Text selectable style={{fontSize:uiSize(theme,13),color:c.foregroundMuted,lineHeight:leading(theme,20)}}>{item.data.raw}</Text>}
      </View>;
    },
  });
  const transform=client.addTimelineTransformer({id:kind,query:{itemType:"user_message"},transform({item}){
    // Leave rich/attachment messages with the host. A transformed row would
    // otherwise hide their native controls and other plugins' references.
    if(!client.sidebarView.isActive("office")||item.images?.length||
       ("attachments" in item&&Array.isArray(item.attachments)&&item.attachments.length)||
       !taskMessage(item.text))return;
    return {items:[{type:"plugin",kind,version:1,data:{raw:item.text}}]};
  }});
  return ()=>{transform();renderer();};
}
