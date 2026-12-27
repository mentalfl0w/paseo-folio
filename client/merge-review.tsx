import {ApproveCopy} from "./approve-copy";
import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import {bulkBlock,bulkChoices} from "./bulk-review";
import {useWorkspace} from "@getpaseo/plugin/client";
import {progressStore,progressKey} from "./review-progress";
import {target,replaceFragment} from "../shared/rewrite";
import {Rewrite} from "./rewrite";
import {useMergePreview} from "./merge-preview";
import {ReviewCanvas} from "./review-canvas";
import React,{useState} from "react";
import {View,Text,Pressable,TextInput} from "react-native";
import {useRpc,type PluginScreenProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import type {revisionChains} from "../shared/lineage";
import type {Change} from "../shared/version-diff";
import {mergeLimit,mergeRpc,mergeInput,supported} from "../shared/merge";
import {ChangeView} from "./change-view";
import {palette} from "./visual";

type Entry=ReturnType<typeof revisionChains>[number][number];
type Props={html?:string;workspace:string;theme:PluginScreenProps["theme"];before:Entry;current:Entry;changes:Change[];open:(p:string)=>void;close:()=>void};
const file=(r:Entry)=>({path:r.path,version:r.sha256});
export function MergeReview({html,workspace,theme,before,current,changes,open,close}:Props){
 const save=useRpc(mergeRpc),c=theme.colors,v=palette(c);
 const host=useWorkspace(workspace)?.hostId||"";
 const word=!!html&&before.path.endsWith(".docx");
 const step=html?1:3;
 const [initial]=useState(()=>{
   const store=progressStore(progressKey(host,workspace,before,current),changes.length);
   try{
    const data=store.load();
    for(const [i,text] of Object.entries(data?.rewrites||{}))replaceFragment(before.path,changes[Number(i)],text);
    return {store,data};
   }catch{return {store:null,data:null}}
 });
 const [choices,set]=useState<(boolean|null)[]>(()=>initial.data?.choices??changes.map(()=>null));
 const [page,go]=useState(Math.floor((initial.data?.position||0)/step)),[busy,wait]=useState(false),[error,fail]=useState("");
 const [rewrites,update]=useState<Record<string,string>>(initial.data?.rewrites??{});
 const [prior,remember]=useState<typeof choices>();
 const block=bulkBlock(before.path,changes);
 function bulk(accept:boolean){
   if(busy||accept&&block)return;
   remember(choices);set(bulkChoices(before.path,changes,accept));
   write(-1);fail("");ask(false);
 }
 const [writing,write]=useState(-1);
 const [confirm,ask]=useState(false),[lost,conflict]=useState(!initial.store);
 const [saved,done]=useState<Awaited<ReturnType<typeof save>>>();
 const ext=before.path.split(".").pop()!;
 const [name,rename]=useState(()=>initial.data?.name??before.path.split("/").pop()!.replace(/(-人工修订)?(\.[^.]+)$/,tr("-合并版$2","-merged$2")));
 const preview=useMergePreview(html,{workspace,before:file(before),after:file(current),rewrites,decisions:choices.map(Boolean),name:"Folio-Preview."+ext});
 const finished=React.useRef(false);
 React.useLayoutEffect(()=>{
   if(!initial.store||finished.current)return;
   try{initial.store.store({choices,position:page*step,name,rewrites})}catch{conflict(true)}
 },[choices,page,rewrites,name]);
 function clear(){
   try{initial.store?.store(null)}catch{}
   finished.current=true;
 }
 function revise(i:number,text?:string){
   remember(undefined);
   const next={...rewrites};
   if(text){replaceFragment(before.path,changes[i],text);next[i]=text}else delete next[i];
   update(next);set(old=>old.map((d,k)=>k===i?null:d));write(-1);fail("");
 }
 const pending=choices.filter(x=>x===null).length,accepted=choices.filter(Boolean).length;
 const row={flexDirection:"row" as const,alignItems:"center" as const,flexWrap:"wrap" as const,gap:7};
 const muted={color:c.foregroundMuted,fontSize:uiSize(theme,13),lineHeight:leading(theme,20)};
 const button=(title:string,fn:()=>void,primary=false,disabled=false,selected?:boolean)=>
  <Pressable accessibilityRole="button" accessibilityState={{disabled:busy||disabled,selected}} disabled={busy||disabled} onPress={fn}
    style={{minHeight:40,justifyContent:"center",maxWidth:"100%",paddingHorizontal:12,paddingVertical:9,borderRadius:8,borderWidth:1,borderColor:primary?v.accent:selected?"#b96953":v.line,
     backgroundColor:primary?v.accent:selected?"#a14a3321":c.surface0,opacity:disabled?.45:1}}>
   <Text style={{color:primary?v.onAccent:selected&&v.light?"#963d29":v.ink,fontSize:uiSize(theme,13),fontWeight:"500"}}>{title}</Text>
  </Pressable>;
 function choose(index:number,value:boolean){
   remember(undefined);write(-1);
   if(word){
     const next=choices.findIndex((d,i)=>i>index&&d===null);
     const first=choices.findIndex((d,i)=>i!==index&&d===null);
     if(next>=0||first>=0)go(next>=0?next:first);
   }
   set(old=>old.map((d,i)=>i===index?value:d));fail("");ask(false);
 }
 async function publish(){
   if(busy||pending)return;
   const input=mergeInput.safeParse({workspace,before:file(before),after:file(current),name:name.trim(),decisions:choices,rewrites});
   if(!input.success){fail(tr("请使用新的文件名，保留扩展名，不含文件夹路径。","Use a new file name with the same extension and no folder path."));return}
   wait(true);fail("");
   try{const result=await save(input.data);clear();done(result)}
   catch{fail(tr("未生成。请检查文件名是否重复、两份文件是否有变化，或保留复杂格式的原文后重试。","Check for duplicate names and changed files. Keep complex formatting intact and retry."))}
   finally{wait(false)}
 }
 if(saved)return <View style={{gap:9,padding:20}}>
   <Text selectable style={{color:v.emphasis,fontWeight:"600"}}>{tr("已生成 · ","Created · ")}{saved.path}</Text>
   <Text style={muted}>{saved.collected?tr("两份原文件均已保留。","Both originals kept."):tr("文件已保存，版本登记失败，请从文件夹打开。","Saved but version tracking failed. Open from folder.")}</Text>
   <ApproveCopy {...saved} {...{theme,workspace}}/>
   <View style={row}>{button(tr("打开合并版","Open merged file"),()=>open(saved.path),false)}{button(tr("完成","Done"),close)}</View>
 </View>;
 const commands=word&&<View style={{...row,justifyContent:"center",paddingHorizontal:8,paddingVertical:7,borderBottomWidth:1,borderColor:v.line}}>
   {button(tr("上一处","Previous"),()=>{write(-1);go(page-1)},false,!page)}
   <Text accessibilityLiveRegion="polite" style={muted}>{page+1} / {changes.length}</Text>
   {button(tr("下一处","Next"),()=>{write(-1);go(page+1)},false,page>=changes.length-1)}
   {button(tr("接受","Accept"),()=>choose(page,true),choices[page]!==false,!supported(before.path,changes[page])||accepted>=mergeLimit(before.path)&&!choices[page],choices[page]===true)}
   {button(tr("拒绝","Reject"),()=>choose(page,false),false,false,choices[page]===false)}
 </View>;
 const content=<View style={{gap:html?12:11,paddingVertical:10,borderTopWidth:html?0:1,borderColor:v.line}}>
  <View style={row}>
   <Icon name="FileText" size={17} color={v.emphasis}/>
   <Text style={{fontSize:uiSize(theme,16),fontWeight:"600",color:v.ink,flexGrow:1}}>{tr("审阅助手改动","Review agent edits")}</Text>
   {button(html?tr("退出审阅","Exit review"):tr("返回对比","Back to comparison"),()=>lost?ask(true):close())}
  </View>
  {confirm&&<View style={row}><Text style={muted}>{tr("本次进度未保存，仍要退出吗？","Progress not saved. Exit anyway?")}</Text>{button(tr("继续审阅","Continue review"),()=>ask(false))}{button(tr("放弃并退出","Discard and exit"),close)}</View>}
  <Text style={muted}>{tr("底稿 · ","Base copy · ")}{before.path}</Text>
  <Text style={{...muted,color:lost?"#b35f46":v.emphasis}}>{lost?tr("进度未保存，请检查浏览器存储或其他窗口。","Progress not saved. Check browser storage or other windows."):initial.data?tr("已恢复进度 · 自动保存至此浏览器","Restored · Autosaved in this browser"):tr("已自动保存至此浏览器","Autosaved in this browser")}</Text>
  <View style={{...row,backgroundColor:v.soft,paddingHorizontal:12,paddingVertical:9,borderRadius:8}}>
    <Text accessibilityLiveRegion="polite" style={{fontSize:uiSize(theme,13),fontWeight:"500",color:v.emphasis}}>{tr("已接受 ","Accepted ")}{accepted}　{tr("已拒绝 ","Rejected ")}{choices.length-pending-accepted}　{tr("待决定 ","Undecided ")}{pending}</Text>
  </View>
  {changes.length>1&&<View style={row}>
    {button(tr("全部接受","Accept all"),()=>bulk(true),false,!!block||accepted===choices.length)}
    {button(tr("全部拒绝","Reject all"),()=>bulk(false),false,choices.every(d=>d===false))}
    {prior&&button(tr("撤销批量","Undo batch"),()=>{set(prior);remember(undefined);fail("")})}
    {!!block&&<Text style={muted}>{block}</Text>}
  </View>}
  {html&&!word&&<View style={row}>
    {button(tr("上一处","Previous"),()=>{write(-1);go(page-1)},false,!page)}
    <Text style={{...muted,flex:1,textAlign:"center"}}>{page+1} / {changes.length}</Text>
    {button(tr("下一处","Next"),()=>{write(-1);go(page+1)},false,page+1>=changes.length)}
  </View>}
  {changes.slice(page*step,page*step+step).map((base,j)=>{
    const i=page*step+j,change=rewrites[i]?replaceFragment(before.path,base,rewrites[i]):base;
    const allowed=supported(before.path,change),selected=choices[i],part=target(before.path,change);
    return <View key={i} style={{gap:7,paddingBottom:8,borderBottomWidth:1,borderColor:v.line}}>
     <View style={row}>
       <Text style={{fontSize:uiSize(theme,14),fontWeight:"600",color:v.ink,flexGrow:1}}>{i+1}　{!change.before?tr("新增","Added"):!change.after?tr("删除","Deleted"):tr("修改","Edited")}{selected===null?"":selected?tr("  ·  已接受","  · Accepted"):tr("  ·  已拒绝","  · Rejected")}</Text>
       {!word&&button(tr("接受","Accept"),()=>choose(i,true),selected===true,!allowed||accepted>=mergeLimit(before.path)&&!selected,selected===true)}
       {!word&&button(tr("拒绝","Reject"),()=>choose(i,false),false,false,selected===false)}
     </View>
     <ChangeView {...{change,theme}} first={!word} last={!word}/>
     {allowed&&part&&(writing===i?<Rewrite {...part} {...{theme,host}} cancel={()=>write(-1)} apply={text=>revise(i,text)}/>:<View style={row}>
       {button(tr("让 AI 重写","Rewrite with AI"),()=>write(i))}
       {rewrites[i]&&button(tr("恢复原建议","Restore suggestion"),()=>revise(i))}
     </View>)}
     {rewrites[i]&&selected===null&&<Text style={muted}>{tr("已重写，请确认是否接受。","Rewritten. Review before accepting.")}</Text>}
     {!allowed&&<Text style={muted}>{tr("此项涉及公式或结构变化，暂不支持合并。请拒绝此项以保留底稿。","Formula or structure changes cannot be merged. Reject to keep the base copy.")}</Text>}
    </View>
  })}
  {!html&&changes.length>3&&<View style={row}>{button(tr("上一页","Previous page"),()=>{write(-1);go(page-1)},false,!page)}<Text style={muted}>{page+1} / {Math.ceil(changes.length/3)}</Text>{button(tr("下一页","Next page"),()=>{write(-1);go(page+1)},false,(page+1)*3>=changes.length)}</View>}
  {accepted>=mergeLimit(before.path)&&pending>0&&<Text style={muted}>{tr("一次最多接受 12 处改动。","Accept up to 12 edits at once.")}</Text>}
  {html&&!!pending&&<Text style={muted}>{tr("逐项确认后即可生成合并版。","Review all edits before merging.")}</Text>}
  {(!html||!pending)&&<View style={row}>
   <TextInput maxLength={120} accessibilityLabel={tr("合并版文件名","Merged file name")} editable={!busy} value={name} onChangeText={s=>{rename(s);fail("")}} style={{flex:1,minWidth:html?260:165,fontSize:uiSize(theme,14),color:v.ink,borderWidth:1,borderColor:v.line,borderRadius:8,padding:10}}/>
   {button(busy?tr("正在生成…","Creating…"):tr("生成合并版","Create merged copy"),publish,true,!!pending)}
  </View>}
  {!pending&&!accepted&&<Text style={muted}>{tr("全部拒绝后，将另存一份未改动的底稿。","Rejecting all edits saves an unchanged copy.")}</Text>}
  {!!error&&<Text accessibilityLiveRegion="polite" style={{...muted,color:v.ink}}>{error}</Text>}
 </View>
 return html?<ReviewCanvas commands={commands} {...{html,changes,theme,choices,preview,rewrites,path:before.path}} index={page} go={n=>{if(!busy){write(-1);go(n);ask(false)}}}>{content}</ReviewCanvas>:content;
}
