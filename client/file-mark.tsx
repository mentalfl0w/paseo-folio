import {uiSize} from "./visual";
import React from "react";
import {View,Text} from "react-native";
import {Icon} from "@getpaseo/plugin/client/ui";
import type {PluginScreenProps} from "@getpaseo/plugin/client";
import {palette} from "./visual";

export function FileMark({path,theme,compact}:{path:string;compact?:boolean;theme:PluginScreenProps["theme"]}){
 const ext=path.split(".").pop()?.toLowerCase()??"";
 const sheet=["xlsx","csv","xls","et"].includes(ext);
 const color=sheet?"#197756":["pptx","ppt","dps","pdf","ofd"].includes(ext)?"#BC583C":"#416ABF";
 if(compact)return <View aria-hidden style={{backgroundColor:color+"15",borderRadius:8,padding:7}}>
   <Icon name={sheet?"Table2":["pptx","ppt","dps"].includes(ext)?"Presentation":"FileText"} size={17} color={palette(theme.colors).light?color:theme.colors.foreground}/>
 </View>;
 const light=palette(theme.colors).light;
 return <View aria-hidden style={{width:42,height:48,justifyContent:"center",alignItems:"center"}}>
   <View style={{height:44,width:34,borderRadius:6,borderWidth:1,borderColor:color+"45",backgroundColor:light?color+"0C":"#EBF1EE",paddingTop:5,alignItems:"center"}}>
     <Icon name={sheet?"Table2":["pptx","ppt","dps"].includes(ext)?"Presentation":"FileText"} size={18} color={color}/>
   </View>
   <View style={{position:"absolute",bottom:1,left:0,backgroundColor:color,paddingHorizontal:5,paddingVertical:2,borderRadius:4}}>
    <Text style={{fontSize:uiSize(theme,10),fontWeight:"700",color:"#FFFFFF",letterSpacing:.4}}>{ext.toUpperCase().slice(0,5)}</Text>
   </View>
 </View>;
}
