import {modelLabel} from "./discovery";
import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import React,{useEffect,useState} from "react";
import {usePaseo,useRpc,type PluginScreenProps} from "@getpaseo/plugin/client";
import {TextInput,View,Text,Pressable} from "react-native";
import {available,models} from "./readiness";
import {getDefault,type ModelChoice} from "./model-preference";
import {rewriteRpc} from "../shared/rewrite";
import {palette} from "./visual";

type Option=ModelChoice&{label:string};
export function Rewrite({theme,host,original,suggestion,apply,cancel}:{
 theme:PluginScreenProps["theme"];host:string;original:string;suggestion:string;
 apply:(value:string)=>void;cancel:()=>void;
}){
 const api=usePaseo(),run=useRpc(rewriteRpc),c=theme.colors,v=palette(c);
 const [options,list]=useState<Option[]>(),[pick,select]=useState(0),[instruction,type]=useState("");
 const [busy,wait]=useState(false),[error,fail]=useState(""),[expand,show]=useState(false);
 const model=options?.[pick];
 useEffect(()=>{
  let live=true;
  api.providers.waitForReady({timeoutMs:12000}).then(({entries})=>{
    if(!live)return;
    const pref=getDefault(host);
    const all=entries.filter(available).flatMap(p=>models(p).map(m=>({provider:p.provider,model:m.id,label:modelLabel(p.provider,m)})));
    select(Math.max(0,all.findIndex(m=>m.provider===pref?.provider&&m.model===pref.model)));list(all);
  }).catch(()=>{if(live)list([])});
  return ()=>{live=false};
 },[host]);
 const live=React.useRef(true);
 useEffect(()=>{live.current=true;return ()=>{live.current=false}},[]);
 async function request(){
  if(!model||busy)return;
  wait(true);fail("");
  try{
   const {text}=await run({choice:{provider:model.provider,model:model.model},original,suggestion,instruction:instruction.trim()||tr("精简表述，保留原意","Shorten while preserving meaning")});
   if(live.current)apply(text);
  }catch{if(live.current)fail(tr("未获得可用的新写法。请调整要求或更换模型后重试。","No usable rewrite. Adjust instructions or switch models."))}
  finally{if(live.current)wait(false)}
 }
 const btn=(text:string,action:()=>void,strong=false,disabled=false)=><Pressable accessibilityRole="button" onPress={action} disabled={disabled} style={{padding:9,backgroundColor:strong?v.accent:c.surface0,borderRadius:7,opacity:disabled?.55:1}}>
  <Text style={{fontSize:uiSize(theme,13),color:strong?v.onAccent:v.emphasis}}>{text}</Text></Pressable>;
 return <View style={{gap:8,backgroundColor:v.soft,padding:10,borderRadius:10}}>
   <Text style={{fontSize:uiSize(theme,13),color:v.ink,fontWeight:"600"}}>{tr("只重写这一处","Rewrite only this selection")}</Text>
   <TextInput accessibilityLabel={tr("重写要求","Instructions")} multiline numberOfLines={2} maxLength={400} editable={!busy} value={instruction} onChangeText={type} placeholder={tr("精简表述，保留原意","Shorten while preserving meaning")} placeholderTextColor={c.foregroundMuted} style={{minHeight:64,lineHeight:leading(theme,21),padding:10,backgroundColor:c.surface0,color:v.ink,fontSize:uiSize(theme,14),borderRadius:7}}/>
   {model?btn(model.label+" · "+model.provider+" ▾",()=>show(!expand),false,busy):<Text style={{color:v.ink}}>{options?tr("请先在设置中启用模型。","Enable a model in settings first."):tr("正在查找模型…","Finding models…")}</Text>}
   {expand&&options?.map((m,i)=><React.Fragment key={i}>{btn(m.label+" · "+m.provider,()=>{select(i);show(false)})}</React.Fragment>)}
   <Text style={{fontSize:uiSize(theme,12),lineHeight:leading(theme,18),color:c.foregroundMuted}}>{tr("仅发送本处原文、建议和要求。新写法由你确认。","Only this passage, suggestion and instructions are sent. Review before accepting.")}</Text>
   <View style={{flexDirection:"row",gap:8}}>{btn(busy?tr("重写中…","Rewriting…"):tr("生成新建议","Generate suggestion"),request,true,!model||busy)}{btn(busy?tr("不采用结果","Discard result"):tr("取消","Cancel"),cancel)}</View>
   {!!error&&<Text style={{color:v.ink,fontSize:uiSize(theme,13)}}>{error}</Text>}
 </View>
}
