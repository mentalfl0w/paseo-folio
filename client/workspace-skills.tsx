import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import {ScrollView,Icon} from "@getpaseo/plugin/client/ui";
import {useWorkspace,usePaseo,type PluginHostProps} from "@getpaseo/plugin/client";
import {instruction,parseSkill,records,skillKey,type Instruction} from "./reuse";
import {tr} from "./lang";
import {uiSize,palette} from "./visual";
import {appendDraft} from "./commands";

export function WorkspaceSkills({theme,folder,back,draft,insert,initial}:{theme:PluginHostProps["theme"];folder:string;back:()=>void;draft:string;insert:(next:string,original:string)=>boolean;initial?:string}){
 const api=usePaseo(),w=useWorkspace(folder),rows=records(w?.metadata??{},skillKey,instruction);
 const [pending,preview]=useState<Instruction>(),[chosen,select]=useState<string|undefined>(initial),[busy,wait]=useState(false);
 const [error,say]=useState(""),[confirm,ask]=useState(false);
 const selected=rows.find(r=>r.id===chosen);
 const item=pending??selected;
 const existing=pending&&rows.find(r=>r.title.toLowerCase()===pending.title.toLowerCase());
 const ui=uiSize(theme,14),c=theme.colors,v=palette(c),body={color:v.ink,fontSize:ui,lineHeight:Math.ceil(ui*1.5)},muted={...body,color:v.muted,fontSize:uiSize(theme,13)};
 const button=(name:string,fn:()=>void,primary=false)=><Pressable accessibilityRole="button" disabled={busy} onPress={fn} style={{minHeight:44,padding:10,justifyContent:"center",backgroundColor:primary?v.accent:c.surface1,borderRadius:9}}>
  <Text style={{...body,color:primary?v.onAccent:v.emphasis}}>{name}</Text></Pressable>;
 function reset(){preview(undefined);select(undefined);say("");ask(false)}
 async function save(value:Instruction|null){
  if(!w||busy)return;
  const prior=existing||selected;
  const id=prior?.id??value?.id;
  if(!id)return;
  wait(true);
  try{
   const handle=api.workspaces.ref(w.ref),fresh=await handle.refresh();
   const current=records(fresh?.metadata??{},skillKey,instruction);
   if(!fresh||fresh.workspaceDirectory!==w.directory||JSON.stringify(current.find(r=>r.id===id))!==JSON.stringify(prior)||
     (!prior&&current.some(r=>r.title.toLowerCase()===value?.title.toLowerCase())))throw Error();
   await handle.setMetadata({[skillKey+id]:value?{...value,id}:null});
   if(initial)back();else reset();
  }catch{say(tr("无法保存，请刷新后重试。","Could not save. Refresh and try again."))}finally{wait(false)}
 }
 function pick(){
  const picker=document.createElement("input");picker.type="file";picker.accept=".md";
  picker.onchange=async()=>{
   const f=picker.files?.[0];if(!f)return;
   try{
    if(!/\.md$/i.test(f.name)||f.size>65536)throw Error();
    const next=parseSkill(await f.text());reset();preview(next);
   }catch{say(tr("请选择 UTF-8 Markdown 文件，包含 name 或一级标题，正文最多 10000 字。","Choose UTF-8 Markdown with a name or H1 and up to 10,000 characters."))}
  };
  picker.click();
 }
 function use(){
  if(!selected?.enabled)return;
  const next=appendDraft(draft,tr("技能说明 · ","Skill instructions · ")+selected.title+"\n"+selected.body);
  if(next.length>12000||draft.trimStart().startsWith("/")||!insert(next,draft))say(tr("请检查原有命令和草稿长度后重试。","Check existing commands and draft length before retrying."));
 }
 return <View style={{gap:12}}>
  <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:10}}>
   {button(tr("返回","Back"),item&&!initial?reset:back)}
   <Text style={{...body,fontWeight:"600",flexShrink:1}}>{item?.title??tr("工作区技能","Workspace skills")}</Text>
  </View>
  <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:310}} contentContainerStyle={{gap:10}}>
   {item?<>
    <Text style={muted}>{pending?tr("仅保存以下说明到当前工作区，不安装脚本。同名更新保留启用状态。","Only these instructions are saved here. No scripts. Updates keep the enabled state."):tr("插入草稿后，发送时会把全文交给助手。","Inserted text goes to the agent when you send.")}</Text>
    <Text selectable style={body}>{item.body}</Text>
    {existing&&<><Text style={muted}>{tr("当前版本","Current version")}</Text><Text selectable style={body}>{existing.body}</Text></>}
   </>:<>
    <Text style={muted}>{tr("在本工作区的不同助手间共用文字说明。导入同名文件可更新。助手原生技能由各自的服务管理。","Share instructions across agents here. Import the same name to update. Native skills are managed by each provider.")}</Text>
    {rows.map(r=><Pressable key={r.id} accessibilityRole="button" accessibilityLabel={r.title} onPress={()=>{select(r.id);say("")}} style={{flexDirection:"row",alignItems:"center",gap:10,minHeight:50}}>
     <Icon name="Sparkles" color={v.muted} size={ui+2}/><Text style={{...body,flex:1}}>{r.title}</Text>
     <Text style={muted}>{r.enabled?tr("已启用","Enabled"):tr("已停用","Disabled")}</Text><Icon name="ChevronRight" color={v.muted} size={ui}/>
    </Pressable>)}
   </>}
  </ScrollView>
  {!!error&&<Text style={body} accessibilityRole="alert">{error}</Text>}
  <View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>
   {pending?button(existing?tr("确认更新","Update"):tr("确认安装","Install"),()=>void save({...pending,enabled:existing?.enabled??true}),true):
    selected?<>
     {selected.enabled&&button(tr("放入输入框","Insert into chat"),use,true)}
     {button(selected.enabled?tr("停用","Disable"):tr("启用","Enable"),()=>void save({...selected,enabled:!selected.enabled}))}
     {button(confirm?tr("确认删除","Confirm delete"):tr("删除","Delete"),()=>confirm?void save(null):ask(true))}
    </>:typeof document!=="undefined"?button(tr("导入 SKILL.md","Import SKILL.md"),pick,true):<Text style={muted}>{tr("请在桌面端导入。","Import on desktop.")}</Text>}
  </View>
 </View>;
}
