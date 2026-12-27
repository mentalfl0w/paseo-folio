import {tr,place} from "./lang";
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
export function ChangeView({change,theme,markdown=false,first=true,last=true}:{change:Change;theme:Theme;markdown?:boolean;first?:boolean;last?:boolean}){
 const c=theme.colors,v=palette(c),context=change.context;
 const prose={fontSize:uiSize(theme,14),lineHeight:leading(theme,24),color:v.muted};
 const surrounding=(text:string)=><View style={{gap:7}}>
   {text.split("\n").map((line,index)=>{
     const heading=markdown&&/^#{1,6}\s+(.+)/.exec(line);
     return <Text key={index} selectable style={heading?{...prose,fontWeight:"600",color:v.ink}:prose}>
       {heading?heading[1]:markdown?line.replace(/^[-*+]\s+/,"• "):line}
     </Text>
   })}
 </View>;
 const side=(after:boolean)=>{
   const block=after?change.after:change.before,other=after?change.before:change.after;
   if(!block)return null;
   const label=after?(other?tr("修改后","After"):tr("新增","Added")):(other?tr("修改前","Before"):tr("删除","Deleted"));
   const location=/^(?:第 \d+ (行|段)|正文 \d+( · 标题)?)$/u.test(block.location)?"":place(block.location);
   return <View style={{gap:5,paddingLeft:14,borderLeftWidth:3,borderColor:after?c.statusSuccess:c.statusDanger}}>
    <Text style={{fontSize:uiSize(theme,13),fontWeight:"600",color:v.ink}}>{label}{location?" · "+location:""}</Text>
    <Highlight text={block.text} other={other?.text||""} after={after} theme={theme}/>
   </View>;
 };
 return <View style={{gap:16,paddingVertical:6}}>
   {first&&!!context?.leading&&surrounding(context.leading)}
   {side(false)}{side(true)}
   {last&&!!context?.trailing&&surrounding(context.trailing)}
 </View>
}
