import {english,tr} from "./lang";
import {readableAnswer} from "./message-text";
import {excerpt,sourceId} from "../shared/excerpt";
import {useComposers} from "@getpaseo/plugin/client";
import React,{useEffect,useRef,useState} from "react";
import {View,Text,Pressable} from "react-native";
import {Icon,copyText,TextInput} from "@getpaseo/plugin/client/ui";
import {useAgent,usePaseo,type PluginChatFooterItemProps} from "@getpaseo/plugin/client";
import {answer,retryText,retryEnglish} from "./answer";
import {palette} from "./visual";

export function AnswerActions({agentId,host,theme}:PluginChatFooterItemProps){
  const composers=useComposers({agentId});
  const api=usePaseo(),agent=useAgent(agentId);
  const [row,set]=useState<ReturnType<typeof answer>>(),[mode,show]=useState<"edit"|"retry"|null>(null);
  const [value,edit]=useState(""),[notice,say]=useState(""),[busy,wait]=useState(false);
  const [width,resize]=useState(0);
  const [more,expand]=useState(false);
  const lock=useRef(false);
  const idle=agent?.hostId===host.id&&agent.status==="idle"&&agent.attentionReason!=="permission";
  const ready=useRef(false);
  useEffect(()=>{
    ready.current=idle;
    return ()=>{ready.current=false};
  },[idle]);
  useEffect(()=>{
    if(notice!==tr("已复制回答","Response copied"))return;
    const id=setTimeout(()=>say(""),1800);
    return ()=>clearTimeout(id);
  },[notice]);
  const ui=theme.fontSize?.sm??12,content=(theme.fontSize?.content??15);
  const c=theme.colors,v=palette(c);
  async function readTurns(limit:number){
    const page=await api.agents.ref(agentId).timeline.refetch({direction:"tail",limit,wholeTurns:true,projection:"projected"});
    if(page.agentId!==agentId||page.gap||page.staleCursor||page.error)return;
    return answer(page.entries,page.activeSegmentStartSeq??0,page.retirements??[]);
  }
  async function latest(){
    const row=await readTurns(1);
    if(!row?.regenerated)return row;
    // A retry is an appended turn. Recover the original editable question,
    // ignoring any earlier retry instructions and respecting history boundaries.
    const history=await readTurns(12);
    return history?.seq===row.seq?history:row;
  }
  useEffect(()=>{
    let live=true;
    expand(false);set(undefined);show(null);say("");edit("");
    if(idle)void latest().then(x=>{if(live)set(x)}).catch(()=>{});
    return ()=>{live=false};
  },[api,agentId,idle]);
  if(!row||!idle)return null;
  const body=readableAnswer(row.body);
  if(!body)return null;
  function quote(){
    const composer=composers[0];
    if(!composer||composers.length!==1)return;
    try{
      if(body.length>4000){say(tr("回答较长，请选中需要的段落后引用。","Select the relevant paragraphs to quote this long reply."));return}
      const item=excerpt(body,globalThis.crypto.randomUUID(),location.origin+location.pathname,english());
      if(item){
        composer.addAttachment({sourceId,item});
        void composer.focus().catch(()=>{});
        say("");
      }
    }catch{say(tr("暂时无法引用，可复制回答后继续提问。","Cannot quote right now. Copy the reply to follow up."))}
  }
  async function submit(){
    if(lock.current||!mode||!row)return;
    lock.current=true;wait(true);say("");
    try{
      const current=await latest(),handle=api.agents.ref(agentId);
      if(!current||current.seq!==row.seq||current.body!==row.body||!ready.current){
        say(tr("对话已更新，请核对最新回复。","Chat updated. Check the latest reply."));return;
      }
      await handle.send(mode==="retry"?tr(retryText,retryEnglish):value.trim());
      show(null);
    }catch{say(tr("暂时无法确认发送结果，请先查看对话。","Check the chat before resending."))}
    finally{lock.current=false;wait(false)}
  }
  const narrow=width>0&&width<ui*31;
  function button(label:string,icon:string,fn:()=>void,primary=false,disabled=false){
    return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={icon==="Ellipsis"?{expanded:more}:undefined} onPress={fn} disabled={disabled||busy}
      style={({pressed})=>({flexDirection:"row",alignItems:"center",maxWidth:"100%",gap:4,minHeight:Math.max(40,ui+20),paddingHorizontal:8,borderRadius:6,
        opacity:disabled||busy?.55:1,backgroundColor:primary?v.accent:pressed?v.soft:"transparent"})}>
      <Icon name={icon} size={ui+3} color={primary?v.onAccent:c.foregroundMuted}/>
      <Text style={{flexShrink:1,fontSize:ui,color:primary?v.onAccent:mode?c.foreground:c.foregroundMuted}}>{icon==="Copy"?tr("复制","Copy"):icon==="Quote"?tr("引用","Quote"):label}</Text>
    </Pressable>
  }
  return <View testID="folio-answer-actions" onLayout={e=>resize(e.nativeEvent.layout.width)} style={{marginVertical:3,gap:4,width:"100%",maxWidth:820}}>
    {!mode?<View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:2}}>
      {button(tr("复制回答","Copy response"),"Copy",()=>{void copyText(body).then(()=>say(tr("已复制回答","Response copied")),()=>say(tr("复制失败，请选中文字后复制。","Copy failed. Select the text and copy manually.")))})}
      {composers.length===1&&typeof location!=="undefined"&&button(tr("引用回答","Quote response"),"Quote",quote)}
      {(!narrow||more)&&button(tr("重新生成","Regenerate"),"RefreshCw",()=>{say("");show("retry")})}
      {more&&!!row.question.trim()&&button(tr("编辑提问","Edit prompt"),"Pencil",()=>{say("");edit(row.question);show("edit")})}
      <View testID={more?"folio-native-open":"folio-native-folded"}>
        {button(more?tr("收起","Collapse"):tr("更多","More"),"Ellipsis",()=>expand(x=>!x))}
      </View>
    </View>:<View style={{backgroundColor:v.canvas,padding:14,gap:10,borderRadius:14,borderColor:v.line,borderWidth:1}}>
      <Text style={{fontSize:ui,fontWeight:"600",color:v.ink}}>{mode==="edit"?tr("编辑提问","Edit prompt"):tr("重新生成回答","Regenerate response")}</Text>
      {mode==="edit"&&<TextInput autoFocus multiline editable={!busy} accessibilityLabel={tr("修改提问内容","Edit prompt")} value={value} onChangeText={edit}
        style={{fontSize:content,lineHeight:content*1.55,minHeight:88,maxHeight:240,textAlignVertical:"top",color:v.ink,padding:10,borderRadius:9,backgroundColor:c.surface0}}/>}
      <Text style={{color:c.foregroundMuted,fontSize:ui,lineHeight:ui*1.5}}>{mode==="retry"?tr("请助手在当前对话中重新回答，保留原回答。会使用一次模型请求。","Ask again in this chat and keep the original reply. Uses one model request."):tr("修改后作为新消息发送，保留原对话和草稿。原附件不会重复发送。","Send as a new message. Your chat and draft are preserved. Attachments will not be resent.")}</Text>
      <View style={{flexDirection:"row",justifyContent:"flex-end",gap:8,flexWrap:"wrap"}}>
        {button(tr("取消","Cancel"),"X",()=>{show(null);say("")})}
        {button(mode==="edit"?tr("发送修改","Send edit"):tr("确认重新生成","Confirm regeneration"),"ArrowUp",submit,true,mode==="edit"&&!value.trim())}
      </View>
    </View>}
    {!!notice&&<Text accessibilityLiveRegion="polite" style={{fontSize:ui,color:v.emphasis,paddingHorizontal:10}}>{notice}</Text>}
  </View>;
}
