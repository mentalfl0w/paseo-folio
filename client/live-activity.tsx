import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import React,{useState} from "react";
import {Pressable,Text,View} from "react-native";
import {Icon} from "@getpaseo/plugin/client/ui";
import type {PluginChatFooterItemProps} from "@getpaseo/plugin/client";
import type {WorkRun} from "../shared/work-run";
import {receipts,progress} from "./progress";
import {palette} from "./visual";

const motion=`
@keyframes folioBreath {0%,100% {transform:translateY(0);opacity:.42} 45% {transform:translateY(-3px);opacity:1}}
.folio-activity{display:inline-flex;align-items:center;gap:4px;height:20px}
.folio-activity i{display:block;width:5px;height:5px;border-radius:100%;background:currentColor;animation:folioBreath 1.35s ease-in-out infinite}
.folio-activity i:nth-child(2){animation-delay:.16s}
.folio-activity i:last-child{animation-delay:.32s}
@media(prefers-reduced-motion:reduce){.folio-activity i{animation:none}}
`;
type Props={theme:PluginChatFooterItemProps["theme"];run?:WorkRun;permission:boolean};
export function LiveActivity({theme,run,permission}:Props){
 const [open,toggle]=useState(false);
 const c=theme.colors,v=palette(c),status=progress(run,run?.turn,permission);
 const {done,summary}=receipts(run);
 const active=run?.steps.find(s=>s.state==="running");
 const hint=permission||active?status.hint:summary;
 return <View testID="folio-live" style={{marginVertical:4,gap:8,maxWidth:820}}>
   <View style={{flexDirection:"row",gap:8,alignItems:"center",minHeight:44}}>
    <View style={{padding:5,borderRadius:12,backgroundColor:permission?c.surface2:"transparent"}}>
     <Icon name={permission?"CircleHelp":active?.kind==="read"?"BookOpen":active?.kind==="search"?"Search":active?.kind==="write"?"FileText":"Sparkles"} size={16} color={permission?c.statusWarning:v.emphasis}/>
    </View>
    <View accessibilityLiveRegion="polite" style={{flex:1,gap:5}}>
     <View style={{flexDirection:"row",gap:10,alignItems:"center",flexWrap:"wrap"}}>
      <Text style={{fontWeight:"500",fontSize:uiSize(theme,14),color:v.ink}}>{status.title}</Text>
      {!permission&&typeof document!=="undefined"&&React.createElement("span",{className:"folio-activity","aria-hidden":true,style:{color:v.emphasis}},
       React.createElement("style",null,motion),...[0,1,2].map(i=>React.createElement("i",{key:i})))}
     </View>
     {!!hint&&<Text numberOfLines={2} style={{fontSize:uiSize(theme,13),lineHeight:leading(theme,19),color:c.foregroundMuted}}>{hint}</Text>}
    </View>
    {!!done.length&&<Pressable accessibilityRole="button" accessibilityLabel={tr("处理记录","Activity")} accessibilityState={{expanded:open}} onPress={()=>toggle(!open)}
     style={{minHeight:44,paddingHorizontal:6,flexDirection:"row",alignItems:"center",gap:5}}>
     <Text style={{fontSize:uiSize(theme,13),color:v.emphasis}}>{open?tr("收起","Collapse"):tr("查看过程","View activity")}</Text>
     <Icon name={open?"ChevronUp":"ChevronDown"} size={14} color={v.emphasis}/>
    </Pressable>}
   </View>
   {open&&<View style={{marginLeft:17,borderLeftWidth:1,borderColor:v.line,paddingLeft:22,gap:10}}>
    {!!run?.omitted&&<Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{tr("仅显示最近的处理记录","Recent activity only")}</Text>}
    {done.map(s=><View key={s.id} style={{flexDirection:"row",alignItems:"center",gap:8}}>
     <Icon name="Check" size={14} color={v.emphasis}/>
     <Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{s.kind==="write"?(s.note==="replayed"?tr("已复用","Reused"):tr("已保存","Saved")):s.kind==="read"?tr("已阅读","Read"):tr("已查找","Searched")}</Text>
     <Text selectable numberOfLines={2} style={{flex:1,fontSize:uiSize(theme,14),color:v.ink}}>{s.target}</Text>
    </View>)}
   </View>}
 </View>
}
