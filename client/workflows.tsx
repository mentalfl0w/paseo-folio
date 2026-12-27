import React,{useState} from "react";
import {Text,View,Pressable} from "react-native";
import {Modal,TextInput,ScrollView,Icon} from "@getpaseo/plugin/client/ui";
import {usePaseo,useWorkspace,type PluginHostProps} from "@getpaseo/plugin/client";
import {flowKey,workflow,records,fromTask,instantiate,parameters,type Flow} from "./reuse";
import type {Plan} from "../shared/plan";
import {tr} from "./lang";
import {palette,uiSize} from "./visual";

export function Workflows({theme,folder,task,close,start}:{theme:PluginHostProps["theme"];folder:string;task?:Plan;close:()=>void;start:(p:Plan)=>void}){
 const api=usePaseo(),w=useWorkspace(folder),rows=records(w?.metadata??{},flowKey,workflow);
 const [flow,set]=useState(()=>task?fromTask(task):undefined),[editing,edit]=useState(!!task);
 const [values,fill]=useState(new Map<string,string>()),[error,say]=useState(""),[busy,wait]=useState(false),[confirm,ask]=useState(false);
 const c=theme.colors,v=palette(c),ui=uiSize(theme,14),body={fontSize:ui,lineHeight:Math.ceil(ui*1.5),color:v.ink},muted={...body,color:v.muted};
 const display=(s:string)=>s.replace(/\{\{([^{}\r\n]{1,48})\}\}/g,(original,k:string)=>values.get(k.trim())?.trim()||original);

 const action=(label:string,fn:()=>void,primary=false)=><Pressable accessibilityRole="button" disabled={busy} onPress={fn}
  style={{backgroundColor:primary?v.accent:c.surface1,padding:11,borderRadius:10,minHeight:44,justifyContent:"center"}}>
   <Text style={{...body,color:primary?v.onAccent:v.emphasis}}>{label}</Text></Pressable>;
 const input=(label:string,value:string,change:(s:string)=>void,max:number,multi=false)=><View key={label} style={{gap:5}}>
  <Text style={muted}>{label}</Text>
  <TextInput accessibilityLabel={label} value={value} onChangeText={change} multiline={multi} maxLength={max} editable={!busy}
   style={{...body,borderWidth:1,borderColor:v.line,padding:10,borderRadius:9,minHeight:multi?86:46,maxHeight:170,textAlignVertical:"top"}}/>
 </View>;
 const [original,snapshot]=useState<Flow>();
 function choose(f?:Flow){snapshot(f);set(f);fill(new Map());edit(false);ask(false);say("")}
 async function save(remove=false){
  if(!flow||!w||busy)return;
  const parsed=workflow.safeParse({...flow,steps:flow.steps.filter(t=>t.trim())});
  if(!remove&&(!parsed.success||parameters(parsed.data).includes("")))return say(tr("请检查名称和参数，最多 40 步，每步 180 字。","Check the name and fields. Up to 40 steps of 180 characters each."));
  wait(true);
  try{
   const handle=api.workspaces.ref(w.ref),fresh=await handle.refresh();
   const current=records(fresh?.metadata??{},flowKey,workflow).find(f=>f.id===flow.id);
   if(!fresh||fresh.workspaceDirectory!==w.directory||(!task&&JSON.stringify(current)!==JSON.stringify(original))) {
    say(tr("此工作流已变化，请重新打开。","Workflow changed. Reopen it."));return;
   }
   await handle.setMetadata({[flowKey+flow.id]:remove?null:parsed.data!});
   if(task)close();else choose();
  }catch{say(tr("保存失败，请重试。","Could not save. Try again."))}finally{wait(false)}
 }
 const title=editing?tr("保存工作流","Save workflow"):flow?display(flow.title):tr("工作流","Workflows");
 return <Modal open title={title} onOpenChange={b=>{if(!b&&!busy)close()}}><Modal.Content>
  <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:420}} contentContainerStyle={{gap:14,padding:3}}>
   {!flow?<>
    <Text style={muted}>{tr("选择工作流，生成可编辑的新任务。","Choose a workflow to draft a new task.")}</Text>
    {rows.map(f=><Pressable key={f.id} accessibilityRole="button" accessibilityLabel={f.title} onPress={()=>choose(f)} style={{flexDirection:"row",alignItems:"center",gap:12,minHeight:54}}>
     <Icon name="ListChecks" size={ui+4} color={v.emphasis}/><View style={{flex:1}}><Text style={body}>{f.title}</Text>
     <Text numberOfLines={2} style={muted}>{f.steps.length+tr(" 步"," steps")}{f.note?" · "+f.note:""}</Text></View>
     <Icon name="ChevronRight" size={ui} color={v.muted}/>
    </Pressable>)}
    {!rows.length&&<Text style={muted}>{tr("打开任务，选择「存为工作流」。","Open a task and choose Save as workflow.")}</Text>}
   </>:editing?<>
    <Text style={muted}>{tr("用 {{名称}} 标记每次要填写的内容。仅保存下方文字，请先检查并移除敏感信息。","Use {{name}} for fields to fill each time. Only the text below is saved. Remove sensitive details.")}</Text>
    {input(tr("名称","Name"),flow.title,title=>set({...flow,title}),120)}
    {input(tr("步骤 · 每行一步","Steps · one per line"),flow.steps.join("\n"),t=>set({...flow,steps:t.split("\n")}),7240,true)}
    {input(tr("要求与交付格式","Requirements and output"),flow.note,note=>set({...flow,note}),1500,true)}
   </>:<>
    {flow.steps.map((s,i)=><Text key={i} style={body}>{i+1}. {display(s)}</Text>)}
    {!!flow.note&&<Text style={muted}>{display(flow.note)}</Text>}
    {parameters(flow).map(k=>input(k,values.get(k)??"",t=>fill(new Map(values).set(k,t)),500))}
    <Text style={muted}>{tr("下一步可编辑任务并重新选择文件。不会沿用旧附件和对话。","Edit the new task and choose files next. Previous attachments and chats stay behind.")}</Text>
   </>}
  </ScrollView>
  {!!error&&<Text accessibilityRole="alert" style={body}>{error}</Text>}
  {flow&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:8,paddingTop:14}}>
   {action(task?tr("取消","Cancel"):tr("返回","Back"),()=>task?close():choose())}
   {editing?action(tr("保存","Save"),()=>void save(),true):<>
    {action(tr("编辑","Edit"),()=>{edit(true);ask(false)})}
    {original&&action(confirm?tr("确认删除","Confirm delete"):tr("删除","Delete"),()=>confirm?void save(true):ask(true))}
    {action(tr("使用工作流","Use workflow"),()=>{try{start(instantiate(flow,values))}catch{say(tr("请填完参数，或缩短填写内容。","Fill all fields or shorten their values."))}},true)}
   </>}
  </View>}
 </Modal.Content></Modal>;
}
