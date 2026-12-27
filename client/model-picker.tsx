import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import {Icon,ProviderIcon,ScrollView,TextInput} from "@getpaseo/plugin/client/ui";
import type {PluginHostProps} from "@getpaseo/plugin/client";
import {models,type Provider} from "./readiness";
import {modelLabel} from "./discovery";
import {tr} from "./lang";
import {uiSize} from "./visual";

export function ModelPicker({ready,provider,model,theme,hostId,choose}:{
 ready:Provider[];provider:string;model:string;theme:PluginHostProps["theme"];hostId:string;
 choose:(next:string,id:string)=>void;
}){
 const [filter,search]=useState("");
 const c=theme.colors,ui=uiSize(theme,14);
 const groups=ready.map(agent=>{
   const label=agent.label||agent.provider;
   const items=models(agent).filter(m=>[agent.provider,label,m.id,modelLabel(agent.provider,m)].join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
   return {agent,label,items};
 }).filter(group=>group.items.length);
 return <View style={{gap:12}}>
   <TextInput accessibilityLabel={tr("搜索助手和模型","Search agents and models")} value={filter} onChangeText={search}
     placeholder={tr("搜索助手、来源或模型","Search agents, sources or models")} placeholderTextColor={c.foregroundMuted}
     style={{color:c.foreground,fontSize:ui,minHeight:44,borderRadius:10,backgroundColor:c.surface1,paddingHorizontal:12}}/>
   <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:355}} contentContainerStyle={{gap:12}}>
    {groups.map(({agent,label,items})=><View key={agent.provider} style={{gap:3}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:8,padding:6}}>
       <ProviderIcon provider={agent.provider} hostId={hostId} size={ui+2} color={c.foregroundMuted}/>
       <Text style={{color:c.foregroundMuted,fontSize:ui,flex:1,fontWeight:"500"}}>{label}</Text>
      </View>
      {items.map(m=>{
        const selected=provider===agent.provider&&model===m.id;
        const name=modelLabel(agent.provider,m);
        return <Pressable key={m.id} accessibilityRole="button" accessibilityState={{selected}} accessibilityLabel={label+" · "+name}
          onPress={()=>choose(agent.provider,m.id)} style={({pressed})=>({flexDirection:"row",gap:10,alignItems:"center",minHeight:44,paddingHorizontal:10,paddingVertical:7,borderRadius:9,backgroundColor:selected||pressed?c.surface2:"transparent"})}>
          <Text style={{flex:1,fontSize:ui,color:c.foreground}}>{name}</Text>
          {selected&&<Icon name="Check" color={c.foreground} size={ui+2}/>}
        </Pressable>
      })}
    </View>)}
    {!groups.length&&<Text style={{fontSize:ui,color:c.foregroundMuted}}>{ready.length?tr("没有匹配的模型","No matching models"):tr("请在 Paseo 设置中启用助手并登录。","Enable an agent and sign in via Paseo settings.")}</Text>}
   </ScrollView>
 </View>;
}
