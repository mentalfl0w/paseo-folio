import React,{useState,useEffect} from "react";
import {View,Text,Pressable} from "react-native";
import {Modal,TextInput,ScrollView} from "@getpaseo/plugin/client/ui";
import {useRpc,useWorkspace,usePaseo,type PluginScreenProps} from "@getpaseo/plugin/client";
import {readableCadence,scheduleRpc,scheduleForm,type ScheduleForm,type Action,type ScheduleResult} from "../shared/schedule";
import type {Plan} from "../shared/plan";
import {modelKey,modelSchema} from "../shared/recall";
import {getDefault,validDefault} from "./model-preference";
import {discover} from "./discovery";
import {available,type Provider} from "./readiness";
import {ModelPicker} from "./model-picker";
import {palette,uiSize} from "./visual";
import {tr,english} from "./lang";
type Props=Pick<PluginScreenProps,"host"|"theme"|"navigation">&{folder:string;directory:string;task?:Plan;close:()=>void};
export function Schedules({host,folder,directory,theme,navigation,task,close}:Props){
 const workspace=useWorkspace(folder),request=useRpc(scheduleRpc),api=usePaseo();
 const [form,set]=useState<ScheduleForm>(()=>{
  const pref=modelSchema.safeParse(workspace?.metadata[modelKey]).data??getDefault(host.id);
  return {title:task?.title??"",prompt:task?[task.title,...task.steps.map((s,i)=>(i+1)+". "+s.title),task.note].filter(Boolean).join("\n"):"",
   provider:pref?.provider??"",model:pref?.model??"",days:"weekdays",weekday:1,time:"09:00",zone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",limit:1,english:english()};
 });
 const [create,show]=useState(!!task),[providers,ready]=useState<Provider[]>([]),[picker,pick]=useState(false);
 const [rows,list]=useState<ScheduleResult["rows"]>([]),[info,inspect]=useState<ScheduleResult["detail"]>(),[id,select]=useState("");
 const [confirm,ask]=useState<Action>(),[error,say]=useState(""),[busy,wait]=useState(false);
 const lock=React.useRef(false),row=rows.find(r=>r.id===id);
 const c=theme.colors,v=palette(c),ui=uiSize(theme,14),body={fontSize:ui,lineHeight:Math.ceil(ui*1.5),color:v.ink},muted={...body,color:v.muted,fontSize:uiSize(theme,13)};
 const bar={flexDirection:"row" as const,flexWrap:"wrap" as const,gap:8,alignItems:"center" as const};
 const date=(t:string)=>new Date(t).toLocaleString(english()?"en-US":"zh-CN");
 const labels:Record<string,string>={active:tr("已启用","Active"),paused:tr("已暂停","Paused"),completed:tr("已结束","Ended"),succeeded:tr("运行成功","Succeeded"),failed:tr("运行失败","Failed"),running:tr("运行中","Running")};
 async function run(action:Action){
  if(lock.current)return;
  lock.current=true;wait(true);say("");ask(undefined);
  try{
   const r=await request({workspace:folder,directory,action});
   if(r.status!=="ok")throw Error(r.status);
   if(action.kind==="inspect"){inspect(r.detail);select(action.id)}
   else{list(r.rows);inspect(undefined);select("");show(false)}
  }catch(e){
   const msg=String(e);
   if(action.kind==="run-once"&&msg.includes("uncertain")){
    say(tr("可能仍在后台运行。请刷新查看记录，不要重复提交。","The run may still be active. Refresh the log before retrying."));return;
   }
   say(msg.includes("changed")?tr("目录、模型或计划已变化，请重新检查。","Check the folder, model or schedule."):
    msg.includes("busy")?tr("已有操作正在运行。","Already running."):
    action.kind==="list"||action.kind==="inspect"?tr("读取失败，请检查主机上的 Paseo CLI。","Could not read schedules. Check the host Paseo CLI."):
    tr("操作结果未确认，请先刷新计划，避免重复运行。","Result unconfirmed. Refresh before retrying."));
  }finally{lock.current=false;wait(false)}
 }
 useEffect(()=>{
  let live=true;
  if(!task)void run({kind:"list"});
  void discover(api.providers,()=>live).then(p=>{if(live)ready(p.filter(available))}).catch(()=>{});
  return ()=>{live=false};
 },[]);
 function btn(label:string,fn:()=>void,primary=false){
  return <Pressable key={label} accessibilityRole="button" disabled={busy} onPress={fn} style={{minHeight:44,padding:10,justifyContent:"center",backgroundColor:primary?v.accent:c.surface1,borderRadius:9}}>
   <Text style={{...body,color:primary?v.onAccent:v.emphasis}}>{label}</Text></Pressable>;
 }
 function field(label:string,value:string,change:(v:string)=>void,multi=false){
  return <View style={{gap:4,flexGrow:1,minWidth:100}}><Text style={muted}>{label}</Text>
   <TextInput value={value} accessibilityLabel={label} onChangeText={change} editable={!busy} multiline={multi} style={{...body,minHeight:multi?108:46,maxHeight:180,padding:10,borderWidth:1,borderColor:v.line,borderRadius:9,textAlignVertical:"top"}}/></View>;
 }
 const back=()=>{ask(undefined);say("");pick(false);show(false);select("");inspect(undefined);void run({kind:"list"})};
 const summary=[form.time,form.zone,form.limit+tr(" 次",form.limit===1?" run":" runs"),form.provider+" / "+form.model].join(" · ");
 const submit=()=>{
  if(!scheduleForm.safeParse(form).success||!validDefault(form,providers))return say(tr("请检查模型、名称（100 字）、内容（4000 字）、时间和次数。","Check the model, name (100), prompt (4,000), time and run limit."));
  say("");ask({kind:"create",form});
 };
 const cadence=form.days==="daily"?tr("每天","Daily"):form.days==="weekdays"?tr("周一至周五","Mon–Fri"):tr("每周","Weekly")+" "+(english()?["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]:"日一二三四五六")[form.weekday];
 return <Modal open title={tr("定时任务","Schedules")} onOpenChange={b=>{if(!b&&!busy)close()}}><Modal.Content>
  {picker?<><ModelPicker hostId={host.id} theme={theme} ready={providers} provider={form.provider} model={form.model} choose={(provider,model)=>{set({...form,model,provider});pick(false)}}/>{btn(tr("返回","Back"),()=>pick(false))}</>:
  <ScrollView style={{maxHeight:435}} contentContainerStyle={{gap:13,padding:4}} keyboardShouldPersistTaps="handled">
   {confirm?<>
    <Text style={{...body,fontWeight:"600"}}>{row?.name??form.title}</Text>
    {confirm.kind==="create"&&<Text style={body}>{cadence+" · "+summary}</Text>}
    <Text style={muted}>{directory}</Text>
    {row&&confirm.kind!=="delete"&&<Text style={body}>{row.target.slice(10)} · {readableCadence(row.cadence,english())}</Text>}
    {confirm.kind==="delete"?<Text style={body}>{tr("删除计划和运行记录？已创建的对话保留。","Delete this schedule and its history? Existing chats remain.")}</Text>:<>
     <Text selectable style={body}>{info?.prompt??form.prompt}</Text>
     <Text style={muted}>{tr("Paseo 会在该目录无人值守运行助手，可能修改文件并产生费用。需要主机在线。仅提交上方文字，不附带原任务附件或授权。","Paseo will run unattended here. Files may change and usage may be billed. Keep the host online. Only this text is sent, without task attachments or permissions.")}</Text>
     {confirm.kind==="run-once"&&<Text style={body}>{tr("立即执行也会计入次数上限。","Manual runs count toward the run limit.")}</Text>}
    </>}
   </>:create?<>
    {field(tr("计划名称","Schedule name"),form.title,title=>set({...form,title}))}
    {field(tr("每次执行的内容","Prompt for each run"),form.prompt,prompt=>set({...form,prompt}),true)}
    {btn(form.provider?form.provider+" / "+form.model:tr("选择模型","Choose model"),()=>pick(true))}
    <View style={bar}>{(["daily","weekdays","weekly"] as const).map((days,i)=>btn([tr("每天","Daily"),tr("周一至周五","Mon–Fri"),tr("每周","Weekly")][i],()=>set({...form,days}),form.days===days))}</View>
    {form.days==="weekly"&&<View style={bar}>{(english()?["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]:[..."日一二三四五六"]).map((t,weekday)=>btn(t,()=>set({...form,weekday}),form.weekday===weekday))}</View>}
    <View style={bar}>{field(tr("时间 HH:mm","Time HH:mm"),form.time,time=>set({...form,time}))}
    {field(tr("次数 1–365","Runs 1–365"),String(form.limit||""),n=>set({...form,limit:/^\d{1,3}$/.test(n)?Number(n):0}))}</View>
    <Text style={muted}>{tr("时区 · ","Time zone · ")+form.zone}</Text>
   </>:row&&info?<>
    <Text style={{...body,fontWeight:"600"}}>{row.name}</Text>
    <Text style={muted}>{row.target.slice(10)} · {readableCadence(row.cadence,english())} · {labels[row.status]??row.status}</Text>
    <Text style={muted}>{row.nextRunAt?tr("下次运行 · ","Next run · ")+date(row.nextRunAt):tr("暂无下次运行","No upcoming run")}{info.maxRuns?tr(" · 上限 "," · Limit ")+info.maxRuns:""}</Text>
    <Text selectable style={body}>{info.prompt}</Text>
    <View style={bar}>
     {row.status==="active"&&btn(tr("暂停","Pause"),()=>void run({kind:"pause",id}))}
     {row.status==="paused"&&btn(tr("恢复","Resume"),()=>ask({kind:"resume",id}))}
     {row.status!=="completed"&&btn(tr("立即运行一次","Run once"),()=>ask({kind:"run-once",id}))}
     {(row.status==="completed"||info.runs[0]?.status==="failed")&&btn(tr("调整后新建","Revise and schedule"),()=>{
      const [provider,...rest]=row.target.slice(10).split("/");
      set({...form,prompt:info.prompt,title:row.name,provider,model:rest.join("/"),limit:1});
      inspect(undefined);select("");show(true);
     })}
     {btn(tr("删除","Delete"),()=>ask({kind:"delete",id}))}
    </View>
    <Text style={muted}>{tr("最近运行","Recent runs")}</Text>
    {info.runs[0]?.status==="failed"&&<Text style={muted}>{tr("请检查助手和已生成的文件，避免重复处理。","Check the agent and existing files before retrying.")}</Text>}
    {!info.runs.length&&<Text style={body}>{tr("尚无运行记录","No runs yet")}</Text>}
    {info.runs.map((r,i)=><View key={i} style={bar}>
     <Text style={body}>{date(r.startedAt)} · {labels[r.status]??r.status}</Text>
     {r.agentId&&navigation&&btn(tr("打开对话","Open chat"),()=>{close();navigation.openAgent({agentId:r.agentId!,serverId:host.id})})}
    </View>)}
   </>:<>
    {!busy&&!rows.length&&!error&&<Text style={muted}>{tr("暂无计划。可在任务详情中选择「定时运行」。","No schedules. Choose Schedule in a task to start.")}</Text>}
    {rows.map(r=><Pressable key={r.id} accessibilityRole="button" disabled={busy} onPress={()=>void run({kind:"inspect",id:r.id})} style={{gap:6,minHeight:54,padding:10,borderBottomWidth:1,borderColor:v.line}}>
     <Text style={body}>{r.name}</Text><Text style={muted}>{labels[r.status]??r.status} · {r.nextRunAt?date(r.nextRunAt):r.target.slice(10)}</Text>
    </Pressable>)}
   </>}
  </ScrollView>}
  {(busy||error)&&<Text accessibilityLiveRegion="polite" style={muted}>{busy?tr("正在处理…","Working…"):error}</Text>}
  {!picker&&<View style={{...bar,paddingTop:12}}>
   {confirm?<>{btn(tr("取消","Cancel"),()=>ask(undefined))}{btn(confirm.kind==="delete"?tr("确认删除","Delete schedule"):confirm.kind==="create"?tr("确认创建","Create schedule"):confirm.kind==="resume"?tr("确认恢复","Confirm resume"):tr("确认运行","Confirm run"),()=>void run(confirm),true)}</>:create?<>{btn(tr("计划列表","Schedules"),back)}{btn(tr("检查计划","Review schedule"),submit,true)}</>:<>
    {row&&btn(tr("返回","Back"),back)}
    {btn(tr("刷新","Refresh"),()=>void run(row?{kind:"inspect",id}:{kind:"list"}))}
    {!row&&btn(tr("新建计划","New schedule"),()=>{say("");show(true)},true)}
   </>}
  </View>}
 </Modal.Content></Modal>;
}
