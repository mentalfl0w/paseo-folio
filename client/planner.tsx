import {Schedules} from "./schedules";
import {Workflows} from "./workflows";
import React,{useRef,useState} from "react";
import {View,Text,Pressable,TextInput,ScrollView} from "react-native";
import {useWorkspace,useWorkspaceLayout,useAgent,usePaseo,useRpc,type PluginScreenProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {english,tr} from "./lang";
import {uiSize,palette,leading} from "./visual";
import {field,plan,plans,emptyPlan,scopeKey,readLocal,resumeText,selectedPlan,type Plan,type Material} from "../shared/plan";
import {sectionsRpc,type Sections} from "../shared/sections";
import {readablePath} from "../shared/work-read";
import {catalogRpc} from "../shared/catalog";
import type {Hit} from "../shared/search";
import {documentTarget} from "./reader-target";
import {reveal,chatTabs} from "./passage";
import {Deliveries} from "./deliveries";
import {records} from "./result-records";
import {LaunchTask} from "./launch-task";
type Props=Pick<PluginScreenProps,"theme"|"host"|"navigation">&{folder:string;term?:string;hideHeading?:boolean;focus:(active:boolean)=>void};
const row={flexDirection:"row" as const,alignItems:"center" as const,flexWrap:"wrap" as const,gap:8};
function Session({folder,host,navigation,theme,id}:Props&{id:string}){
 const agent=useAgent(id),layout=useWorkspaceLayout(folder);
 useWorkspaceLayout(folder,s=>s.tabs);
 const tab=chatTabs(layout.get(),true).find(t=>t.id===id);
 const restore=!agent||agent.status==="closed";
 if(restore&&!tab)return null;
 if(agent&&(agent.workspaceId!==folder||agent.hostId!==host.id))return null;
 const title=(restore?tab?.title:agent?.title)||tr("未命名对话","Untitled chat");
 const open=()=>{
  if(restore&&tab){
   layout.focus(tab.tabId);
   navigation?.openWorkspace({workspaceId:folder,serverId:host.id});
  }else navigation?.openAgent({agentId:id,serverId:host.id});
 };
 return <Pressable accessibilityRole="button" accessibilityLabel={(restore?tr("恢复对话","Restore chat"):tr("返回对话","Open chat"))+" "+title}
   onPress={open} style={({pressed})=>({...row,minHeight:44,paddingVertical:8,borderRadius:8,backgroundColor:pressed?theme.colors.surface2:"transparent"})}>
  <Icon name="MessageSquare" size={17} color={theme.colors.foregroundMuted}/>
  <Text numberOfLines={2} style={{flex:1,lineHeight:leading(theme,22),fontSize:uiSize(theme,15),color:theme.colors.foreground}}>{title}</Text>
  <Icon name={restore?"History":"ChevronRight"} size={16} color={theme.colors.foregroundMuted}/>
 </Pressable>;
}
export function Planner(props:Props){
 const w=useWorkspace(props.folder);
 if(!w?.directory||w.hostId!==props.host.id)return null;
 const scope=scopeKey(props.host.id,w.id,w.directory);
 return <Board key={scope} {...props} scope={scope} directory={w.directory}/>;
}
function Board({scope,directory,...props}:Props&{scope:string;directory:string}){
 const {host,theme,folder,navigation}=props;
 const api=usePaseo(),w=useWorkspace(folder),layout=useWorkspaceLayout(folder);
 const list=useRpc(catalogRpc),read=useRpc(sectionsRpc);
 const rows=plans(w?.metadata??{});
 const [recovery,recover]=useState(()=>readLocal(scope));
 const [p,set]=useState<Plan|undefined>(()=>selectedPlan(recovery?.id??null,rows)&&recovery?.updated===rows.find(x=>x.id===recovery?.id)?.updated?recovery:undefined);
 React.useEffect(()=>{props.focus(!!p);return ()=>props.focus(false)},[!!p,props.focus]);
 const [editing,configure]=useState(!!p);
 const [step,typeStep]=useState(""),[msg,say]=useState(""),[query,search]=useState(""),[all,expand]=useState(false);
 const [files,show]=useState<string[]>(),[book,browse]=useState<(Sections&{path:string})>();
 const [excerpt,showExcerpt]=useState(false);
 const [draft,stage]=useState<{text:string;refs:Hit[]}>();
 const [busy,wait]=useState(false),lock=useRef(false);
 const v=palette(theme.colors),c=theme.colors;
 const normal={fontSize:uiSize(theme,15),lineHeight:leading(theme,23),color:v.ink};
 const muted={...normal,fontSize:uiSize(theme,14),color:v.muted};
 const section={...normal,fontWeight:"600" as const,fontSize:uiSize(theme,16)};
 const box={...normal,borderRadius:12,borderWidth:1,borderColor:v.line,backgroundColor:v.canvas,minHeight:46,padding:11};
 const action=(title:string,fn:()=>void,primary=false,label=title,disabled=false)=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={disabled||busy} onPress={fn}
 style={({pressed})=>({borderRadius:8,backgroundColor:primary?v.accent:pressed?v.tint:c.surface1,minHeight:42,minWidth:42,alignItems:"center",justifyContent:"center",paddingHorizontal:14,paddingVertical:8,opacity:disabled||busy?.55:1,maxWidth:"100%"})}>
 <Text style={{...normal,color:primary?v.onAccent:v.emphasis,fontWeight:"500"}}>{title}</Text></Pressable>;
 const status=(s:Plan["state"])=>s==="done"?tr("已完成","Done"):s==="on_hold"?tr("已暂停","Paused"):tr("进行中","In progress");
 const progress=(r:Plan)=>r.steps.filter(s=>s.done).length+" / "+r.steps.length;
 const reset=()=>{typeStep("");showExcerpt(false);show(undefined);browse(undefined);stage(undefined);search("");say("")};
 function edit(next:Plan){
  set(next);stage(undefined);recover(next);say("");
  try{localStorage.setItem(scope,JSON.stringify(next))}catch{say(tr("无法暂存，请手动保存。","Draft storage unavailable. Save manually."))}
 }
 function enter(next:Plan){reset();configure(!next.updated||next.id===recovery?.id);set(next)}
 function close(){reset();set(undefined)}
 async function perform(fn:()=>Promise<void>){
  if(lock.current)return;
  lock.current=true;wait(true);say("");
  try{await fn()}catch{say(tr("无法完成，请检查材料版本或主机连接。","Could not finish. Check the file version and connection."))}
  finally{lock.current=false;wait(false)}
 }
 async function save(next:Plan){
  if(!w||!next.title.trim())throw Error("Title");
  const handle=api.workspaces.ref(w.ref),fresh=await handle.refresh();
  if(fresh?.workspaceDirectory!==directory)throw Error("Folder");
  const old=plans(fresh.metadata??{}).find(x=>x.id===next.id);
  if((old?.updated??0)!==next.updated){
   say(tr("其他窗口已修改此任务，草稿仍保留。请另存任务。","This task changed elsewhere. Save the draft as a new task."));return;
  }
  const saved=plan.parse({...next,updated:Math.max(next.updated+1,Date.now())});
  await handle.setMetadata({[field(saved.id)]:saved});
  if(readLocal(scope)?.id===saved.id){try{localStorage.removeItem(scope)}catch{}recover(undefined)}
  set(saved);return saved;
 }
 function attach(m:Material){
  if(!p)return;
  edit({...p,materials:[...p.materials.filter(x=>x.path!==m.path),m]});
  browse(undefined);show(undefined);search("");
 }
 function choose(path:string){void perform(async()=>{
  const data=await read({workspace:folder,path});
  browse({...data,path});search("");show(undefined);
 })}
 async function open(m:Material){
  const data=await read({workspace:folder,...m}).catch(()=>undefined);
  if(!data){
   say(m.path+tr(" 已变化或不可用。请编辑任务并重新选择材料。"," changed or is unavailable. Edit the task to reselect the file."));
   return;
  }
  const tab=layout.open(documentTarget(m.path),{placement:{type:"focused"}});
  if(data.signature&&/\.docx$/i.test(m.path))reveal(JSON.stringify([host.id,folder,tab.tabId]),{path:m.path,index:-1,signature:data.signature,label:"",paragraph:""});
  navigation?.openWorkspace({workspaceId:folder,serverId:host.id});
 }
 async function prepare(current:Plan){
  const text=resumeText(current,english());
  if(!text)return;
  const refs:Hit[]=[];
  for(const m of current.materials){
   try{
    const data=await read({workspace:folder,...m});
    refs.push({path:m.path,location:data.location??tr("当前文件","Current file"),excerpt:data.excerpt??""});
   }catch{say(m.path+tr(" 已变化或不可用，请重新选择。"," changed or is unavailable. Select it again."));return}
  }
  const saved=await save({...current,state:"in_progress"});
  if(saved){configure(true);stage({text,refs})}
 }
 const related=new Set(p?.materials.map(m=>m.path));
 if(p)for(const r of records(w?.metadata??{}))if(r.origin==="writes"&&p.agents.includes(r.agent))related.add(r.path);
 const active=rows.filter(r=>r.state!=="done");
 const visible=props.term?rows.filter(r=>[r.title,r.note,...r.steps.map(s=>s.title),...r.materials.map(m=>m.path)].some(t=>t?.toLocaleLowerCase().includes(props.term!))):all?rows:active.slice(0,props.term===undefined?3:rows.length);
 const nextStep=p?.steps.findIndex(x=>!x.done);
 const remaining=p?.steps.filter(s=>!s.done).length;
 const done=!!p&&(p.state==="done"||p.steps.length>0&&!remaining);
 const dirty=!!p&&recovery?.id===p.id;
 const [timed,schedule]=useState(false);
 const [flows,browseFlows]=useState(false);
 const home=props.term===undefined;
 return <View style={{gap:home&&!p?6:14,marginTop:home&&!p?10:0}}>
  {timed&&<Schedules {...{host,theme,navigation,folder,directory}} task={p} close={()=>schedule(false)}/>}
  {flows&&<Workflows theme={theme} folder={folder} task={p} close={()=>browseFlows(false)} start={next=>{browseFlows(false);enter(next)}}/>}
  {p?<Pressable accessibilityRole="button" onPress={close} style={{...row,minHeight:44,alignSelf:"flex-start"}}>
    <Icon name={home?"House":"ListChecks"} color={v.muted} size={17}/>
    <Text style={muted}>{home?tr("返回首页","Back to home"):tr("任务列表","Task list")}</Text>
  </Pressable>:(
  <View style={{...row,justifyContent:"space-between"}}>
   {!props.hideHeading&&<Text accessibilityRole="header" style={{...normal,fontSize:uiSize(theme,home?19:22),lineHeight:leading(theme,30),fontWeight:"600"}}>{tr("我的任务","My tasks")}</Text>}
   <View style={row}>
    {!props.term&&rows.length>visible.length&&action(tr("查看全部","View all"),()=>expand(true))}
    {!props.term&&all&&action(tr("收起","Show less"),()=>expand(false))}
    {action(tr("定时任务","Schedules"),()=>schedule(true))}
    {!recovery&&action(tr("工作流","Workflows"),()=>browseFlows(true))}
    {!recovery&&action(tr("＋ 新建任务","＋ New task"),()=>enter(emptyPlan()))}
   </View>
  </View>)}
  {!!msg&&<Text accessibilityLiveRegion="polite" style={normal}>{msg}</Text>}
  {!p&&recovery&&<View style={row}>
   {action(tr("恢复草稿","Restore draft"),()=>enter(recovery),true)}
   <Text style={muted}>{recovery.title}</Text>
   {action(tr("舍弃草稿","Discard draft"),()=>{try{localStorage.removeItem(scope)}catch{}recover(undefined)})}
  </View>}
  {!p&&!visible.length&&!recovery&&<Text style={muted}>{props.term?tr("没有匹配的任务","No matching tasks"):tr("把需要多次跟进的工作放在这里，保留材料和下一步。","Keep files, steps and related chats together for ongoing work.")}</Text>}
  {!p&&visible.map(r=><Pressable accessibilityRole="button" key={r.id} accessibilityLabel={r.title} disabled={!!recovery} onPress={()=>enter(r)} style={({pressed})=>({...row,borderBottomWidth:1,borderColor:v.line,backgroundColor:pressed?v.soft:c.surface0,paddingVertical:10,paddingHorizontal:4})}>
    <Icon name={r.state==="done"?"Check":"ListChecks"} size={21} color={v.emphasis}/>
    <View style={{flex:1,minWidth:100,gap:5}}>
     <Text style={{...normal,fontWeight:"600"}}>{r.title}</Text>
     <Text numberOfLines={2} style={muted}>{r.steps.find(s=>!s.done)?.title||r.note||status(r.state)}</Text>
     {!!r.steps.length&&<View style={{height:3,maxWidth:240,backgroundColor:v.line,borderRadius:5}}><View style={{height:3,borderRadius:5,width:(r.steps.filter(s=>s.done).length*100/r.steps.length+"%") as `${number}%`,backgroundColor:v.accent}}/></View>}
    </View>
    <Text style={muted}>{status(r.state)} {r.steps.length?progress(r):""}</Text>
    <Icon name="ChevronRight" size={18} color={v.emphasis}/>
  </Pressable>)}
  {p&&<View style={{gap:18,paddingBottom:24}}>
   {!editing&&!draft?<View style={{gap:28}}>
    <View style={{...row,justifyContent:"space-between",gap:14}}>
     <View style={{flexGrow:1,flexShrink:1,gap:7}}>
      <Text accessibilityRole="header" style={{...normal,fontWeight:"600",fontSize:uiSize(theme,24),lineHeight:leading(theme,32)}}>{p.title}</Text>
      <Text style={muted}>{status(p.state)}{p.steps.length?" · "+progress(p):""}</Text>
     </View>
     {action(tr("编辑任务","Edit task"),()=>configure(true))}
     {dirty&&action(tr("保存任务","Save task"),()=>void perform(async()=>{await save(p)}),true)}
     {!done&&action(tr("继续到新对话","Continue in new chat"),()=>void perform(()=>prepare(p)),!dirty)}
     {p.state!=="done"&&!remaining&&action(tr("完成任务","Mark done"),()=>void perform(async()=>{await save({...p,state:"done"})}))}
    </View>
    {!!p.steps.length&&<View style={{gap:6}}>
     <Text accessibilityRole="header" style={section}>{tr("任务步骤","Steps")}</Text>
     <View style={{height:4,borderRadius:4,backgroundColor:v.line,marginTop:6,marginBottom:10}}><View style={{height:4,borderRadius:4,backgroundColor:v.accent,width:((p.steps.length-(remaining??0))*100/p.steps.length+"%") as `${number}%`}}/></View>
     {p.steps.map((s,i)=><Pressable key={i} accessibilityRole="checkbox" accessibilityState={{checked:s.done}} accessibilityLabel={s.title}
      disabled={busy} onPress={()=>edit({...p,state:"in_progress",steps:p.steps.map((r,n)=>i===n?{...r,done:!r.done}:r)})}
      style={{...row,padding:12,minHeight:48,borderRadius:8,backgroundColor:i===nextStep?v.soft:"transparent"}}>
      <Icon name={s.done?"Check":"Circle"} size={17} color={v.emphasis}/>
      <Text style={{...normal,flex:1,fontWeight:i===nextStep?"600":"400",color:s.done?v.muted:v.ink,textDecorationLine:s.done?"line-through":"none"}}>{s.title}</Text>
      {i===nextStep&&<Text style={muted}>{tr("下一步","Next")}</Text>}
     </Pressable>)}
    </View>}
    {!!p.note&&<View style={{gap:7}}><Text accessibilityRole="header" style={section}>{tr("进度备注","Progress notes")}</Text><Text selectable style={normal}>{p.note}</Text></View>}
    {!!p.materials.length&&<View style={{gap:6,paddingTop:20,borderTopWidth:1,borderColor:v.line}}>
     <Text accessibilityRole="header" style={section}>{tr("任务材料","Materials")}</Text>
     {p.materials.map(m=><Pressable key={m.path} accessibilityRole="button" accessibilityLabel={tr("打开 ","Open ")+m.path} onPress={()=>void perform(()=>open(m))} style={{...row,minHeight:42}}>
      <Icon name="FileText" size={17} color={v.emphasis}/><Text style={{...normal,flex:1}}>{m.path}</Text><Icon name="ChevronRight" size={16} color={v.muted}/>
     </Pressable>)}
    </View>}
    {!!p.agents.length&&<View style={{gap:4}}><Text accessibilityRole="header" style={section}>{tr("关联对话","Linked chats")}</Text>{p.agents.map(id=><Session key={id} id={id} {...props}/>)}</View>}
    <View style={row}>{action(tr("存为工作流","Save as workflow"),()=>browseFlows(true))}{action(tr("定时运行","Schedule"),()=>schedule(true))}</View>
    {!!related.size&&!dirty&&<Deliveries {...{folder,theme,host,navigation,related}} term=""/>}
   </View>:<>
   <TextInput style={box} accessibilityLabel={tr("任务名称","Task name")} placeholder={tr("任务名称","Task name")} placeholderTextColor={c.foregroundMuted} value={p.title} editable={!busy&&!draft} maxLength={120} onChangeText={title=>edit({...p,title})}/>
   <View style={row}><Text style={muted}>{status(p.state)} · {progress(p)}</Text>{dirty&&<Text style={muted}>{tr("本机草稿","Local draft")}</Text>}</View>
   {!draft&&<>
    {p.steps.map((s,i)=><View key={i} style={row}>
     <Pressable accessibilityRole="checkbox" accessibilityLabel={s.title} accessibilityState={{checked:s.done}} disabled={busy} onPress={()=>edit({...p,state:"in_progress",steps:p.steps.map((r,n)=>i===n?{...r,done:!r.done}:r)})} style={{...row,flex:1,minHeight:44}}>
      <Icon name={s.done?"Check":"Circle"} size={19} color={v.emphasis}/><Text style={{...normal,flex:1,textDecorationLine:s.done?"line-through":"none"}}>{s.title}</Text>
     </Pressable>
     {action("×",()=>edit({...p,steps:p.steps.filter((_,n)=>i!==n)}),false,tr("移除 ","Remove ")+s.title)}
    </View>)}
    {p.steps.length<40&&<View style={row}>
      <TextInput style={{...box,flex:1,minWidth:135}} editable={!busy} placeholderTextColor={c.foregroundMuted} value={step} maxLength={180} accessibilityLabel={tr("步骤","Step")} placeholder={tr("添加一个步骤","Add a step")} onChangeText={typeStep}/>
      {action(tr("添加步骤","Add step"),()=>{edit({...p,state:"in_progress",steps:[...p.steps,{title:step.trim(),done:false}]});typeStep("")},false,undefined,!step.trim())}
    </View>}
    <TextInput style={{...box,minHeight:78}} editable={!busy} value={p.note} multiline maxLength={1500} placeholderTextColor={c.foregroundMuted} accessibilityLabel={tr("进度备注","Progress notes")} placeholder={tr("已确认的信息、待处理问题和下一步…","Decisions, open questions and next steps…")} onChangeText={note=>edit({...p,note})}/>
    <Text style={{...normal,fontWeight:"600"}}>{tr("任务材料","Materials")} · {p.materials.length}/8</Text>
    {p.materials.map(m=><View key={m.path} style={row}>
     <Pressable accessibilityRole="button" accessibilityLabel={tr("打开 ","Open ")+m.path} onPress={()=>void perform(()=>open(m))} style={{flex:1,minWidth:110,minHeight:44,justifyContent:"center"}}>
      <Text style={{...normal,color:v.emphasis}}>{tr("打开 · ","Open · ")}{m.path}</Text>
      <Text style={muted}>{m.section===undefined?tr("仅路径","Path only"):tr("目录位置 ","Outline entry ")+(m.ordinal??m.section+1)}</Text>
     </Pressable>
     {action(tr("重选","Reselect"),()=>choose(m.path),false,tr("重选 ","Reselect ")+m.path)}
     {action("×",()=>edit({...p,materials:p.materials.filter(x=>x!==m)}),false,tr("移除 ","Remove ")+m.path)}
    </View>)}
    {!files&&!book&&p.materials.length<8&&<View style={row}>{action(tr("关联材料","Link files"),()=>void perform(async()=>{search("");show((await list({workspace:folder})).paths.filter(x=>readablePath.safeParse(x).success))}))}</View>}
    {(files||book)&&<>
      <View style={row}>
       <TextInput style={{...box,flex:1,minWidth:160}} placeholderTextColor={c.foregroundMuted} accessibilityLabel={book?tr("筛选章节","Find section"):tr("筛选材料","Find file")} placeholder={book?tr("筛选章节","Find section"):tr("筛选材料","Find file")} value={query} onChangeText={search}/>
       {action(tr("取消","Cancel"),()=>{show(undefined);browse(undefined)})}
      </View>
      {book&&<><Text style={normal}>{book.path} · {book.partial?tr("部分目录","Partial outline"):tr("选择一节或只关联路径","Choose a section or link the path only")}</Text>
      {action(tr("仅关联路径","Link path only"),()=>attach({path:book.path,version:book.version}))}</>}
      <ScrollView style={{maxHeight:230}} contentContainerStyle={{gap:6}}>
       {files?.filter(x=>x.toLowerCase().includes(query.toLowerCase())).map(path=>action(path,()=>choose(path)))}
       {book?.sections.filter(x=>x.title.toLowerCase().includes(query.toLowerCase())).map(x=>action(x.title,()=>attach({path:book.path,version:book.version,section:x.index,ordinal:book.sections.indexOf(x)+1}),false,x.title+" · "+(x.index+1)))}
      </ScrollView>
    </>}
    <Text style={muted}>{tr("保存到当前工作区。新对话只带任务名称、首个未完成步骤、备注及所选材料。","Saved in this workspace. A new chat gets the title, first open step, notes and selected materials only.")}</Text>
    <View style={row}>
     {action(tr("保存任务","Save task"),()=>void perform(async()=>{if(await save(p)){if(p.updated)configure(false);else close()}}),true,undefined,!p.title.trim())}
     {!done&&action(tr("继续到新对话","Continue in new chat"),()=>void perform(()=>prepare(p)),false,undefined,!p.title.trim())}
     {p.state!=="done"&&action(p.state==="on_hold"?tr("恢复任务","Resume task"):tr("暂停任务","Pause task"),()=>edit({...p,state:p.state==="on_hold"?"in_progress":"on_hold"}))}
     {action(p.state==="done"?tr("重新打开","Reopen"):tr("完成任务","Mark done"),()=>edit({...p,state:p.state==="done"?"in_progress":"done"}),false,undefined,p.state!=="done"&&!!remaining)}
     {msg&&dirty&&action(tr("另存任务","Save as new"),()=>edit({...p,id:crypto.randomUUID(),updated:0}))}
    </View>
   </>}
   </>}
   {draft&&<>
    <Text style={normal}>{tr("发送前预览","Review before sending")}</Text>
    {draft.refs.map(x=><View key={x.path} style={{padding:12,borderRadius:12,backgroundColor:v.canvas,gap:6}}><Text style={{...normal,fontWeight:"600"}}>{x.path} · {x.excerpt?x.excerpt.length+tr(" 字符"," characters"):tr("仅路径","Path only")}</Text>
      {!!x.excerpt&&<Text selectable numberOfLines={excerpt?undefined:3} style={muted}>{x.excerpt}</Text>}
     </View>)}
    {draft.refs.some(x=>x.excerpt)&&action(excerpt?tr("收起原文","Collapse excerpts"):tr("展开摘录","Show full excerpts"),()=>showExcerpt(!excerpt))}
    {action(tr("返回修改","Edit task"),()=>stage(undefined))}
    <LaunchTask {...props} compact spaces={w?[w.ref]:[]} lockedWorkspace={{id:folder,directory}} initialRefs={draft.refs}
      planDraft={{title:p.title,step:p.steps.find(s=>!s.done)?.title,text:draft.text,materials:p.materials,created:async id=>{
        const next={...p,agents:[id,...p.agents.filter(a=>a!==id)].slice(0,12)};
        try{if(!await save(next))edit(next)}catch{edit(next)}
      }}}/>
   </>}
  </View>}
 </View>;
}
