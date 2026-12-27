import React from "react";
import {Pressable,Text} from "react-native";
import type {PluginScreenProps} from "@getpaseo/plugin/client";
import {leading,palette,uiSize} from "./visual";

type Props={
 theme:PluginScreenProps["theme"]; title:string; label?:string;
 primary?:boolean; disabled?:boolean; onPress:()=>void;
};
export function ReviewAction({theme,title,label=title,primary,disabled,onPress}:Props){
 const c=theme.colors,v=palette(c);
 return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
  accessibilityState={{disabled:!!disabled}} onPress={onPress}
  style={({pressed})=>({maxWidth:"100%",minHeight:44,alignItems:"center",justifyContent:"center",
   paddingHorizontal:13,paddingVertical:7,borderRadius:8,opacity:disabled?.55:pressed?.78:1,
   backgroundColor:primary?v.accent:pressed?c.surface2:c.surface1})}>
   <Text style={{fontSize:uiSize(theme,14),lineHeight:leading(theme,21),color:primary?v.onAccent:v.ink,fontWeight:"500"}}>{title}</Text>
 </Pressable>;
}
