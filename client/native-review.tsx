import {ApproveCopy} from "./approve-copy";
import React,{useEffect,useRef,useState} from "react";
import {View,Text,Pressable,ScrollView} from "react-native";
import {useRpc,type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {HtmlFrame,TextInput,type HtmlFrameHandle} from "@getpaseo/plugin/client/ui";
import {nativeList,nativeSave,wordCopyRpc,wordEdit,type WordAnchor,type NativeEntry} from "../shared/word-review";
import {tr} from "./lang";
import {palette,uiSize,leading} from "./visual";
import {Rewrite} from "./rewrite";

type Props=Pick<PluginFilePanelProps,"theme"|"host"|"workspaceId"|"tab">&{
 anchor?:WordAnchor;pending?:boolean;source:string;bytes:Uint8Array;html:string;selection:string;exit:()=>void;open:(name:string,review?:boolean)=>void;outputs:()=>void;
};
export function NativeReview({anchor,pending,source,bytes,selection,outputs,html,theme,host,workspaceId:workspace,exit,open,tab}:Props){
 const c=theme.colors,v=palette(c),frame=useRef<HtmlFrameHandle>(null);
 const list=useRpc(nativeList),resolve=useRpc(nativeSave),copy=useRpc(wordCopyRpc);
 const [sha256,hash]=useState(""),[rows,setRows]=useState<NativeEntry[]>(),[index,go]=useState(0);
 const [choices,set]=useState<(boolean|null)[]>([]),[replacement,edit]=useState(""),[ai,ask]=useState(false);
 const [name,rename]=useState(source.split("/").pop()!.replace(/\.docx$/i,selection?tr("-修订稿.docx","-tracked.docx"):tr("-审定稿.docx","-reviewed.docx")));
 const [error,fail]=useState(""),[busy,wait]=useState(false),[small,resize]=useState(false),[saved,done]=useState<{path:string;sha256:string}>(),[leaving,confirm]=useState(false);
 const [base,acceptBase]=useState(false);
 const current=rows?.[index],decided=choices.filter(d=>d!==null).length;
 const complete=decided>0&&decided===choices.length;
 const dirty=!saved&&!!(replacement||decided);
 useEffect(()=>{tab.setModified(dirty);return ()=>tab.setModified(false)},[dirty,tab]);
 useEffect(()=>{
   let live=true;
   (async()=>{
     const digest=await crypto.subtle.digest("SHA-256",bytes.slice().buffer as ArrayBuffer);
     const sha=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
     const entries=selection?[]:await list({workspace,source,sha256:sha});
     if(live){hash(sha);setRows(entries);set(entries.map(()=>null))}
   })().catch(()=>{if(live)fail(tr("读取失败，请重新打开原件。","Cannot read revisions. Reopen the file."))});
   return ()=>{live=false};
 },[source,bytes,workspace,selection]);
 function focus(){
   frame.current?.postMessage({kind:"folio-native",index,choices,rows,selection,anchor,dark:!v.light,size:theme.fontSize?.content});
 }
 useEffect(focus,[index,choices,rows,theme.fontSize?.content,v.light]);
 function decide(value:boolean|null){
   if(!current?.editable||busy)return;
   const next=choices.map((d,i)=>i===index?value:d);
   set(next);fail("");confirm(false);
   const target=next.findIndex((d,i)=>i>index&&d===null&&rows?.[i].editable);
   if(value!==null&&target>=0)go(target);
 }
 async function save(){
   if(busy||!sha256)return;
   wait(true);fail("");
   try{
     const input={source,sha256,name:name.trim(),workspace};
     const result=selection?await copy({...input,track:true,anchor,base,edits:[{before:selection,after:replacement}]}):await resolve({...input,choices});
     done(result);
   }catch{fail(tr("未保存。请核对文件名、原件版本和选文是否唯一。如覆盖已有插入，请先确认采用原修订。复杂域请在 Word 处理。","Could not save. Check the filename, original version and unique selection. Confirm overlapping insertions or review complex fields in Word."))}
   finally{wait(false)}
 }
 const normal={fontSize:uiSize(theme,14),lineHeight:leading(theme,22),color:v.ink};
 const muted={...normal,fontSize:uiSize(theme,13),color:v.muted};
 const row={flexDirection:"row" as const,alignItems:"center" as const,flexWrap:"wrap" as const,gap:8};
 function button(label:string,fn:()=>void,primary=false,disabled=false){
   return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy||disabled} onPress={fn}
    style={({pressed})=>({minHeight:42,maxWidth:"100%",justifyContent:"center",paddingHorizontal:12,paddingVertical:7,borderRadius:8,backgroundColor:primary?v.accent:pressed?c.surface2:c.surface1,opacity:busy||disabled?.5:1})}>
    <Text style={{...normal,color:primary?v.onAccent:v.ink}}>{label}</Text>
   </Pressable>;
 }
 const title=selection?tr("修订选文","Revise selection"):tr("Word 修订","Word revisions");
 return <View style={{flex:1,backgroundColor:c.surface0}} onLayout={e=>resize(e.nativeEvent.layout.width<Math.max(820,58*normal.fontSize))}>
  <View style={{...row,padding:10,borderBottomWidth:1,borderColor:v.line}}>
   {button(tr("返回文档","Back to document"),()=>dirty?confirm(true):exit())}
   <Text accessibilityRole="header" style={{...normal,fontWeight:"600",flexGrow:1}}>{title}{!small?"  ·  "+source.split("/").pop():""}</Text>
   {!saved&&current&&<View style={row}>
    {button(tr("上一处","Previous"),()=>go(index-1),false,!index)}
    <Text style={normal} accessibilityLiveRegion="polite">{index+1} / {rows?.length}</Text>
    {button(tr("下一处","Next"),()=>go(index+1),false,index+1===rows?.length)}
    {button(tr("接受","Accept"),()=>decide(true),true,!current.editable)}
    {button(tr("拒绝","Reject"),()=>decide(false),false,!current.editable)}
   </View>}
  </View>
  {leaving&&<View style={{...row,padding:10}}><Text style={normal}>{tr("尚未保存副本。","Copy not saved.")}</Text>{button(tr("继续审阅","Continue"),()=>confirm(false))}{button(tr("放弃并返回","Discard"),exit)}</View>}
  <View style={{flex:1,minHeight:0,flexDirection:small?"column":"row"}}>
   <View style={{flex:1,minHeight:0,minWidth:0}}>
    <HtmlFrame html={html} fill scrollEnabled ref={frame} onMessage={raw=>{
     const m=raw as {kind?:string;index?:number};
     if(m?.kind==="folio-ready")focus();
     if(m?.kind==="native-select"&&typeof m.index==="number"&&Number.isInteger(m.index)&&rows?.[m.index])go(m.index);
    }}/>
   </View>
   <ScrollView style={{flexGrow:0,...small?{maxHeight:"44%",borderTopWidth:1}:{width:352,borderLeftWidth:1},borderColor:v.line}} contentContainerStyle={{padding:18,gap:14}}>
    {saved?<><Text accessibilityLiveRegion="polite" style={{...normal,fontWeight:"600"}}>{tr("已保存副本","Copy saved")}</Text>
     <Text selectable style={normal}>{saved.path}</Text>
     {selection||decided<choices.length?
      button(selection?tr("审阅修订稿","Review draft"):tr("继续审阅副本","Resume review"),()=>{try{open(saved.path,true)}catch{fail(tr("请打开副本并选择 Word 修订。","Open the copy and choose Word revisions."))}},true):
      <ApproveCopy workspace={workspace} theme={theme} {...saved} show={outputs}/>}
     {button(tr("打开副本","Open copy"),()=>{
       try{open(saved.path)}catch{fail(tr("副本已保存，请从文件列表打开。","Saved. Open the copy from Files."))}
     })}
     {!!error&&<Text accessibilityLiveRegion="polite" style={normal}>{error}</Text>}
    </>:<>
     {selection?<><Text style={muted}>{tr("原文","Original")}</Text><Text selectable style={normal}>{selection}</Text>
      {anchor?.cell!==undefined&&<Text style={muted}>{tr("表格单元格","Table cell")}</Text>}
      {pending&&<Pressable accessibilityRole="checkbox" accessibilityState={{checked:base}} disabled={busy} onPress={()=>{fail("");acceptBase(!base)}} style={{minHeight:44,justifyContent:"center"}}>
       <Text style={normal}>{base?"☑ ":"☐ "}{tr("若改动覆盖已有插入，先在副本中接受该处修订","Accept overlapping insertions in the copy before revising them")}</Text>
      </Pressable>}
      <TextInput accessibilityLabel={tr("修改后","Replacement")} value={replacement} onChangeText={text=>{fail("");acceptBase(false);edit(text)}} placeholder={tr("输入替换文字","Enter replacement text")} placeholderTextColor={v.muted} multiline maxLength={1500} style={{...normal,minHeight:90,padding:10,borderColor:v.line,borderWidth:1,borderRadius:8}}/>
      {ai?<Rewrite theme={theme} host={host.id} original={selection} suggestion={replacement||selection} apply={text=>{edit(text);fail("");acceptBase(false);ask(false)}} cancel={()=>ask(false)}/>:selection.length<=900&&button(tr("让 AI 重写","Rewrite with AI"),()=>ask(true))}
      <Text style={muted}>{tr("新文字将以 Folio 为作者写入 Word 修订记录。","New revisions will be attributed to Folio.")}</Text>
     </>:current?<><Text style={{...normal,fontWeight:"600"}}>{current.author||tr("未知作者","Unknown author")}</Text>
      <Text style={muted}>{current.date&&Number.isFinite(Date.parse(current.date))?new Date(current.date).toLocaleString(tr("zh-CN","en-US")):current.date}</Text>
      {!!current.before&&<Text selectable style={{...normal,borderLeftWidth:3,borderColor:c.statusDanger,paddingLeft:10}}>{tr("删除 · ","Deleted · ")}{current.before}</Text>}
      {!!current.after&&<Text selectable style={{...normal,borderLeftWidth:3,borderColor:c.statusSuccess,paddingLeft:10}}>{tr("插入 · ","Inserted · ")}{current.after}</Text>}
      {!current.editable?<Text style={normal}>{tr("结构或格式修订，保留至 Word 处理。","Structural or formatting revision. Review in Word.")} {current.kind}</Text>:
       <Text style={normal}>{choices[index]===null?tr("待审阅","Pending"):choices[index]?tr("已接受","Accepted"):tr("已拒绝","Rejected")}</Text>}
      {choices[index]!==null&&button(tr("撤销决定","Undo decision"),()=>decide(null))}
      <Text style={muted}>{tr("已处理 ","Reviewed ")}{decided} / {rows?.length}{tr("。未处理的修订会保留。"," · Pending revisions will be kept.")}</Text>
     </>:!error&&<Text style={normal}>{rows?tr("正文没有可显示的修订。","No revisions in the document body."):tr("正在读取…","Reading…")}</Text>}
     {!!(selection||current)&&<>
      {choices.length>1000&&<Text style={normal}>{tr("超过 1000 处修订，请在 Word 中合并。","More than 1,000 revisions. Merge in Word.")}</Text>}
      <Text style={muted}>{tr("另存为","Save as")}</Text>
      <TextInput accessibilityLabel={tr("副本文件名","Copy name")} value={name} onChangeText={rename} maxLength={120} style={{...normal,padding:10,minHeight:44,borderRadius:8,borderWidth:1,borderColor:v.line}}/>
      {button(selection?tr("保存修订稿","Save tracked copy"):complete?tr("保存合并稿","Save merged copy"):tr("保存审阅进度","Save partial copy"),save,true,!sha256||!name.trim()||(selection?!wordEdit.safeParse({before:selection,after:replacement}).success:!decided||choices.length>1000))}
     </>}
     {!!error&&<Text accessibilityLiveRegion="polite" style={normal}>{error}</Text>}
    </>}
   </ScrollView>
  </View>
 </View>
}
