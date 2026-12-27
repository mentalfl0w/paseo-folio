import React,{useEffect,useRef,useState} from "react";
import {Text,View,Pressable} from "react-native";
import {useRpc,useComposers,useAgents,type PluginSidebarViewProps,type PluginHostProps,type PluginComposerPillPopoverProps} from "@getpaseo/plugin/client";
import {TextInput,ScrollView,Icon} from "@getpaseo/plugin/client/ui";
import {recallRpc,sourceText,type MemoryHit} from "../shared/recall";
import {excerpt,sourceId} from "../shared/excerpt";
import {english,tr} from "./lang";
import {uiSize} from "./visual";

// Composer contributions do not get navigation. Borrow the mounted office sidebar.
let sidebar:PluginSidebarViewProps["navigation"]|undefined;
export function bindHistoryNavigation(nav:PluginSidebarViewProps["navigation"]){
 sidebar=nav;
 return ()=>{if(sidebar===nav)sidebar=undefined};
}
export function revealMessage(hit:MemoryHit){
 if(!hit.message||typeof document==="undefined")return;
 let tries=0;
 const locate=()=>{
   const nodes=Array.from(document.querySelectorAll<HTMLElement>("[data-message-id]"))
     .filter(el=>el.dataset.messageId===hit.message&&el.getClientRects().length);
   if(nodes.length===1){
     nodes[0].scrollIntoView({block:"center",behavior:"instant"});
     if(!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
       nodes[0].animate?.([{backgroundColor:"rgba(92,154,148,.25)"},{backgroundColor:"transparent"}],1600);
   }else if(++tries<8)setTimeout(locate,250);
 };
 setTimeout(locate,450);
}
const pending=new Map<string,string>();
export function stageQuery(host:string,workspace:string,term:string){
 pending.set(JSON.stringify([host,workspace]),term.slice(0,100));
}
export function takeQuery(host:string,workspace:string){
 const id=JSON.stringify([host,workspace]),term=pending.get(id);
 pending.delete(id);return term;
}
// Paseo remounts modal contents when switching between dialog and sheet.
export type RecallView={q:string;rows:MemoryHit[];active?:MemoryHit;note:string;busy:boolean};
type Props={view?:React.MutableRefObject<RecallView|undefined>;workspace:string;theme:PluginHostProps["theme"];initial?:string;skip?:string;
 quote:(hit:MemoryHit)=>boolean;open?:(hit:MemoryHit)=>void};
export function Recall({workspace,theme,initial="",skip,quote,open,view}:Props){
 const find=useRpc(recallRpc);
 const saved=view?.current;
 const [q,set]=useState(saved?.q??initial),[rows,results]=useState<MemoryHit[]>(saved?.rows??[]),[busy,wait]=useState(false);
 const [note,say]=useState(saved?.note??""),[active,select]=useState<MemoryHit|undefined>(saved?.active);
 useEffect(()=>{if(view)view.current={q,rows,active,note,busy}},[view,q,rows,active,note,busy]);
 const rev=useRef(0),c=theme.colors,ui=uiSize(theme,14),sm=uiSize(theme,13);
 const muted={fontSize:sm,color:c.foregroundMuted,lineHeight:Math.ceil(sm*1.5)};
 async function search(){
   if(!q.trim()||busy)return;
   const id=++rev.current;
   wait(true);results([]);select(undefined);say("");
   try{
     const r=await find({workspace,query:q.trim(),skip});
     if(id!==rev.current)return;
     results(r.hits);
     say((r.hits.length?"":tr("没有匹配的消息。","No matching messages. "))+
       tr("已查 ","Searched ")+r.checked+tr(" 个对话"," chats")+(r.partial?tr(" · 仅显示部分结果"," · Partial coverage"):""));
   }catch{if(id===rev.current)say(tr("检索失败，请检查连接。","Search failed. Check the connection."))}
   finally{if(id===rev.current)wait(false)}
 }
 useEffect(()=>{if(saved?saved.busy:initial)void search();return ()=>{rev.current++}},[]);
 function button(label:string,run:()=>void,primary=false){
   return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run}
    style={{minHeight:44,paddingHorizontal:12,alignItems:"center",justifyContent:"center",borderRadius:10,backgroundColor:primary?c.foreground:c.surface2}}>
    <Text style={{fontSize:ui,color:primary?c.surface0:c.foreground}}>{label}</Text>
   </Pressable>;
 }
 const byline=(r:MemoryHit)=>[r.user?tr("我","You"):r.provider,new Date(r.time).toLocaleDateString(english()?"en-US":"zh-CN")].join(" · ");
 const mark=(text:string)=>{
   const at=text.toLowerCase().indexOf(q.toLowerCase().trim());
   if(at<0)return text;
   const n=q.trim().length;
   return <>{text.slice(0,at)}<Text style={{fontWeight:"700",textDecorationLine:"underline"}}>{text.slice(at,at+n)}</Text>{text.slice(at+n)}</>;
 };
 return <View style={{gap:10}}>
  {active?<View style={{gap:10}}>
    <Text style={{fontSize:ui,fontWeight:"600",color:c.foreground}}>{active.title}</Text>
    <Text style={muted}>{byline(active)}</Text>
    <ScrollView style={{maxHeight:300}} contentContainerStyle={{padding:12,backgroundColor:c.surface1,borderRadius:10}}>
     <Text selectable style={{fontSize:theme.fontSize?.content??ui,lineHeight:Math.ceil((theme.fontSize?.content??ui)*1.65),color:c.foreground}}>{mark(active.text)}</Text>
    </ScrollView>
    <View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>
     {button(tr("返回列表","Back"),()=>select(undefined))}
     {open&&button(tr("打开原对话","Open chat"),()=>open(active))}
     {button(tr("引用到草稿","Quote in draft"),()=>{if(!quote(active))say(tr("请先选中一个对话。","Select one chat first."))},true)}
    </View>
  </View>:<>
   <View style={{flexDirection:"row",gap:8}}>
    <TextInput autoFocus={!initial} accessibilityLabel={tr("搜索对话正文","Search chat messages")} value={q} onChangeText={v=>{rev.current++;wait(false);set(v);results([]);say("")}}
     maxLength={100} onSubmitEditing={()=>void search()} placeholder={tr("在当前工作区查找消息","Find messages in this workspace")} placeholderTextColor={c.foregroundMuted}
     style={{minHeight:46,flex:1,fontSize:ui,color:c.foreground,paddingHorizontal:10,borderRadius:10,borderColor:c.border,borderWidth:1}}/>
    {button(tr("查找","Find"),()=>{if(!busy)void search()},true)}
   </View>
   <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:340}}>
    {rows.map(r=>{
      const at=r.text.toLowerCase().indexOf(q.trim().toLowerCase()),start=Math.max(0,at-40);
      return <Pressable key={JSON.stringify([r.agent,r.seq])} accessibilityRole="button" onPress={()=>select(r)}
        style={({pressed})=>({padding:11,gap:5,borderBottomWidth:1,borderBottomColor:c.border,backgroundColor:pressed?c.surface2:"transparent"})}>
       <View style={{flexDirection:"row",gap:8,alignItems:"center"}}>
        <Icon name="MessageSquare" size={ui} color={c.foregroundMuted}/>
        <Text numberOfLines={1} style={{flex:1,fontSize:ui,fontWeight:"500",color:c.foreground}}>{r.title}</Text>
        <Text style={muted}>{byline(r)}</Text>
       </View>
       <Text numberOfLines={3} style={{fontSize:ui,lineHeight:Math.ceil(ui*1.55),color:c.foreground}}>{start?"…":""}{mark(r.text.slice(start,start+210).replace(/\s+/g," "))}</Text>
      </Pressable>;
    })}
   </ScrollView>
  </>}
  <Text style={muted} accessibilityLiveRegion="polite">{busy?tr("正在查找…","Searching…"):note||tr("仅查当前工作区的对话，选中后再引用。","Search this workspace. Choose what to quote.")}</Text>
 </View>;
}

export function ChatRecall({pop,view}:{view?:Props["view"];pop:PluginComposerPillPopoverProps}){
 const composers=useComposers({agentId:pop.agentId});
 const agents=useAgents({where:a=>a.hostId===pop.host.id&&a.workspaceId===pop.workspaceId&&!a.background});
 const open=sidebar?(hit:MemoryHit)=>{
   const ref=agents.find(r=>r.id===hit.agent);
   if(!ref||!sidebar)return;
   pop.close();sidebar.openAgent(ref);revealMessage(hit);
 }:undefined;
 return <Recall view={view} key={JSON.stringify([pop.host.id,pop.workspaceId,pop.agentId])} open={open} workspace={pop.workspaceId} theme={pop.theme} skip={pop.agentId} quote={hit=>{
   if(composers.length!==1)return false;
   try{
     const item=excerpt(sourceText(hit,english()),crypto.randomUUID(),typeof location==="undefined"?"paseo://folio/excerpt":location.origin+location.pathname,english());
     if(!item)return false;
     composers[0].addAttachment({sourceId,item});pop.close();void composers[0].focus().catch(()=>{});return true;
   }catch{return false}
 }}/>;
}
