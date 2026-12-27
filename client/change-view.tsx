import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import React from "react";
import {Text,View} from "react-native";
import type {PluginScreenProps} from "@getpaseo/plugin/client";
import type {Change} from "../shared/version-diff";
import {palette} from "./visual";
type Theme=PluginScreenProps["theme"];
function Highlight({text,other,theme,after}:{text:string;other:string;theme:Theme;after:boolean}){
 const mark={backgroundColor:after?"#23986333":"#da854633",fontWeight:"600" as const};
 const body={fontSize:uiSize(theme,14),lineHeight:leading(theme,22),color:theme.colors.foreground};
 // Preserve a common passage even when both its introduction and ending changed.
 if(text&&other&&other.includes(text))return <Text selectable style={body}>{text}</Text>;
 if(other&&text.includes(other)){
   const start=text.indexOf(other);
   return <Text selectable style={body}><Text style={mark}>{text.slice(0,start)}</Text>{other}<Text style={mark}>{text.slice(start+other.length)}</Text></Text>
 }
 const a=Array.from(text),b=Array.from(other);
 let i=0,n=0;
 while(i<a.length&&i<b.length&&a[i]===b[i])i++;
 while(n<Math.min(a.length,b.length)-i&&a[a.length-1-n]===b[b.length-1-n])n++;
 return <Text selectable style={body}>
   {a.slice(0,i).join("")}<Text style={mark}>{a.slice(i,a.length-n).join("")}</Text>{a.slice(a.length-n).join("")||(!a.length?tr("（空白）","(empty)"):"")}
 </Text>;
}
export function ChangeView({change,theme}:{change:Change;theme:Theme}){
 const c=theme.colors,v=palette(c),muted={fontSize:uiSize(theme,12),lineHeight:leading(theme,18)};
 const side=(after:boolean)=>{
   const block=after?change?.after:change?.before,other=after?change?.before:change?.after;
   if(!block)return null;
   return <View style={{gap:5,padding:11,flex:1,minWidth:190,backgroundColor:after?v.soft:c.surface1,borderRadius:9}}>
    <Text style={{...muted,color:after?v.emphasis:c.foregroundMuted}}>{after?tr("修改后","After"):tr("修改前","Before")}　{block.location}</Text>
    <Highlight text={block.text} other={other?.text||""} after={after} theme={theme}/>
   </View>;
 };
 return <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"stretch",gap:8}}>{side(false)}{side(true)}</View>
}
