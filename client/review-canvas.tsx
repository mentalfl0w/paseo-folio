import {tr} from "./lang";
import {uiSize} from "./visual";
import type {useMergePreview} from "./merge-preview";
import {replaceFragment} from "../shared/rewrite";
import React,{useState,useRef,useEffect} from "react";
import {Text,View,Pressable,ScrollView} from "react-native";
import {type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {HtmlFrame,type HtmlFrameHandle} from "@getpaseo/plugin/client/ui";
import {type Change} from "../shared/version-diff";
import {palette} from "./visual";
type Props=PluginFilePanelProps;
export function ReviewCanvas({html,changes,index,choices,preview,rewrites,path,go,children,commands,theme}:{
 commands:React.ReactNode;preview:ReturnType<typeof useMergePreview>;rewrites:Record<string,string>;path:string;html:string;changes:Change[];index:number;choices:(boolean|null)[];go:(n:number)=>void;children:React.ReactNode;theme:Props["theme"];
}){
 const frame=useRef<HtmlFrameHandle>(null),[narrow,resize]=useState(false),[missing,warn]=useState(false);
 const v=palette(theme.colors),word=path.endsWith(".docx");
 const focus=()=>{
   const items=preview.show?changes.map((item,i)=>{
    if(!choices[i])return {...item,before:item.after,after:item.before};
    return rewrites[i]?replaceFragment(path,item,rewrites[i]):item;
   }):changes;
   frame.current?.postMessage({kind:"folio-focus",items,index,choices,rewrites,dark:!v.light,size:theme.fontSize?.content,preview:preview.show});
 };
 useEffect(()=>{warn(false);focus()},[index,changes,choices,rewrites,v.light,theme.fontSize?.content,preview.html,preview.show]);
 function receive(raw:unknown){
   const m=raw as {kind?:string;index?:number;found?:boolean};
   if(m?.kind==="folio-ready")focus();
   if(m?.kind==="folio-position"&&m.index===index)warn(!m.found);
   if(m?.kind==="folio-select"&&typeof m.index==="number"&&Number.isInteger(m.index)&&changes[m.index])go(m.index);
 }
 return <View onLayout={e=>resize(e.nativeEvent.layout.width<Math.max(850,58*(theme.fontSize?.base??14)))} style={{flex:1,minHeight:0,flexDirection:narrow?"column":"row",backgroundColor:theme.colors.surface0}}>
  <View style={{flex:1,minWidth:0,minHeight:0}}>
    <View style={{paddingHorizontal:12,paddingVertical:6,flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:8,borderBottomWidth:1,borderColor:v.line}}>
     {[word?tr("修订","Revisions"):tr("助手稿","Agent draft"),tr("合并预览","Merge preview")].map((label,i)=>{
      const active=Boolean(i)===preview.show;
      return <Pressable key={label} accessibilityRole="button" accessibilityState={{selected:active}} onPress={()=>preview.toggle(!!i)} style={{backgroundColor:active?v.soft:"transparent",padding:8,borderRadius:7}}>
       <Text style={{fontSize:uiSize(theme,14),fontWeight:active?"600":"400",color:active?v.emphasis:v.ink}}>{label}</Text>
      </Pressable>;
     })}
     {!narrow&&<Text style={{fontSize:uiSize(theme,12),color:theme.colors.foregroundMuted,flex:1}}>{preview.show?tr("仅显示已接受的改动","Accepted changes only"):missing?tr("请核对审阅栏中的原文","Check original in review panel"):tr("点击高亮处审阅","Select a highlight to review")}</Text>}
     <Pressable accessibilityRole="button" style={{minHeight:40,justifyContent:"center",paddingHorizontal:6}} onPress={focus}><Text style={{color:v.emphasis,fontWeight:"600",fontSize:uiSize(theme,13)}}>{tr("定位本处","Locate")}</Text></Pressable>
    </View>
    {commands}
    {narrow&&missing&&!preview.show&&<Text style={{color:v.ink}}>{tr("请核对审阅栏中的原文","Check original in review panel")}</Text>}
    {preview.status?<View style={{flex:1,justifyContent:"center",alignItems:"center",backgroundColor:v.canvas}}><Text style={{color:v.ink}}>{preview.status}</Text></View>:
    <HtmlFrame key={preview.show?"merged":"proposal"} ref={frame} html={preview.html||html} onMessage={receive} fill scrollEnabled/>}
  </View>
  <ScrollView style={{flexGrow:0,...(narrow?{maxHeight:word?"32%":"50%",borderTopWidth:1}:{width:344,borderLeftWidth:1}),borderColor:v.line}} contentContainerStyle={{padding:18}}>
   {children}
  </ScrollView>
 </View>
}
