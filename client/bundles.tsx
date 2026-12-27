import {tr} from "./lang";
import {uiSize} from "./visual";
import React,{useState} from "react";
import {View,Text,TextInput,Pressable} from "react-native";
import {Icon} from "@getpaseo/plugin/client/ui";
import type {PluginScreenProps} from "@getpaseo/plugin/client";
import {groupPrefix,maxGroups,resolveGroup,shelf} from "./shelf";
import {palette} from "./visual";

type Props={
 theme:PluginScreenProps["theme"];groups:ReturnType<typeof shelf>["groups"];
 selected:string[];available:string[];busy:boolean;
 save:(key:string,value:{name:string;paths:string[]}|null)=>Promise<boolean>;
 select:(paths:string[])=>void;
};
export function Bundles({theme,groups,selected,available,busy,save,select}:Props){
 const c=theme.colors,v=palette(c);
 const [name,setName]=useState(""),[creating,start]=useState(false),[current,show]=useState("");
 const group=groups.find(g=>g.key===current);
 const {found,missing}=resolveGroup(group?.items??[],available);
 const title=name.trim();
 const error=groups.length>=maxGroups?tr("已保存 16 组，请先移除不用的组合。","Remove a set before saving more than 16."):
   groups.some(g=>g.name===title)?tr("已有同名组合，请换个名字。","Choose another name for this set."):"";
 const action=(label:string,fn:()=>void,disabled=false)=>(
   <Pressable accessibilityRole="button" disabled={busy||disabled} onPress={fn} style={{padding:8,opacity:busy||disabled?.45:1}}>
    <Text style={{fontSize:uiSize(theme,13),color:v.emphasis,fontWeight:"500"}}>{label}</Text>
   </Pressable>
 );
 if(!groups.length&&selected.length<2)return null;
 return <View style={{paddingHorizontal:16,paddingVertical:10,borderTopWidth:1,borderColor:v.line,gap:6}}>
   <View style={{flexDirection:"row",gap:6,alignItems:"center",flexWrap:"wrap"}}>
    <Icon name="Folder" color={v.emphasis} size={16}/>
    <Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tr("资料组合","File sets")}</Text>
    {groups.map(g=><Pressable accessibilityRole="button" accessibilityLabel={tr("查看组合 ","View set ")+g.name} key={g.key}
     onPress={()=>{start(false);show(g.key===current?"":g.key)}}
     style={{paddingHorizontal:12,paddingVertical:8,borderRadius:8,backgroundColor:g.key===current?v.soft:v.canvas,maxWidth:"100%"}}>
      <Text numberOfLines={1} style={{fontSize:uiSize(theme,13),color:v.ink}}>{g.name} · {g.items.length}</Text>
    </Pressable>)}
    {selected.length>=2&&action(creating?tr("取消保存","Cancel save"):tr("保存为组合","Save as set"),()=>{show("");start(!creating)})}
   </View>
   {creating&&selected.length>=2&&<>
    <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
     <TextInput autoFocus maxLength={28} accessibilityLabel={tr("组合名称","Set name")} placeholder={tr("给这组资料起个名字","Name this set")} placeholderTextColor={c.foregroundMuted}
      value={name} onChangeText={setName} style={{backgroundColor:v.canvas,color:v.ink,borderRadius:8,padding:10,fontSize:uiSize(theme,14),flex:1}}/>
     {action(tr("保存组合","Save set"),async()=>{
       if(await save(groupPrefix+Date.now().toString(36),{name:title,paths:selected})){start(false);setName("")}
     },!title||!!error)}
    </View>
    <Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{error||tr("只记录文件位置，不复制文件。下次可一键选中。","Stores file paths only. Select the set again in one click.")}</Text>
   </>}
   {group&&<View style={{gap:6,padding:10,borderRadius:10,backgroundColor:v.canvas}}>
    {group.items.map(p=><Text key={p} style={{color:missing.includes(p)?c.statusDanger:v.ink,fontSize:uiSize(theme,13)}}>{p}{missing.includes(p)?tr("  ·  当前列表中未找到","  · Missing from this list"):""}</Text>)}
    <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between"}}>
     {action(tr("移除组合（保留文件）","Remove set and keep files"),async()=>{if(await save(group.key,null))show("")})}
     {action(selected.length?tr("改选这组资料","Switch to this set"):tr("选中这组资料","Use this set"),()=>{select(found);show("")},!!missing.length)}
    </View>
   </View>}
 </View>
}
