import {records,skillKey,instruction} from "./reuse";
import {WorkspaceSkills} from "./workspace-skills";
import {english,tr} from "./lang";
import React,{useEffect,useState} from "react";
import {Text,View,Pressable} from "react-native";
import {Icon,ScrollView,TextInput} from "@getpaseo/plugin/client/ui";
import {usePaseo,useWorkspace,useAgent,useComposers,type PluginComposerPillPopoverProps} from "@getpaseo/plugin/client";
import {appendDraft,choices,commandDraft,localizedTemplates,templateText,type Entry} from "./commands";
import {palette,uiSize} from "./visual";

export function entryLabel(entry:Entry){
 return entry.kind==="skill"||entry.name.startsWith("skill:")?tr("技能","Skill"):entry.kind==="command"?tr("命令","Command"):tr("会话项","Session");
}
export function CommandPanel({pop,skills,back,dialog}:{dialog?:boolean;pop:PluginComposerPillPopoverProps;skills:boolean;back:()=>void}){
 const a=useAgent(pop.agentId),cs=useComposers({agentId:pop.agentId});
 const valid=a?.hostId===pop.host.id&&a?.workspaceId===pop.workspaceId;
 const composer=valid&&cs.length===1?cs[0]:undefined;
 return <DraftPanel folder={pop.workspaceId} theme={pop.theme} skills={skills} back={back} dialog={dialog} agentId={pop.agentId} provider={a?.provider}
   valid={valid} draft={composer?.prompt??""} insert={(preview,original)=>{
     if(!composer||composer.prompt!==original||composer.agent.provider!==a?.provider)return false;
     composer.setPrompt(preview);pop.close();void composer.focus().catch(()=>{});return true;
   }}/>;
}
export function DraftPanel({theme,folder,skills=false,back,dialog=true,agentId,provider,cwd,model,valid=true,draft,insert,manual,initial}:{
 folder?:string;manual?:()=>void;initial?:{entry:Entry;arg:string};
 theme:PluginComposerPillPopoverProps["theme"];skills?:boolean;back:()=>void;dialog?:boolean;agentId?:string;provider?:string|null;cwd?:string;model?:string;
 valid?:boolean;draft:string;insert:(next:string,original:string,command?:string,entry?:Entry)=>boolean;
}){
 const api=usePaseo();
 const [manage,open]=useState<string>();
 const workspace=useWorkspace(folder??"");
 const [query,search]=useState(""),[arg,edit]=useState(initial?.arg??""),[items,set]=useState<Entry[]>([]);
 const [chosen,select]=useState<Entry|undefined>(initial?.entry),[state,status]=useState(""),[rev,reload]=useState(0);
 const [warning,warn]=useState("");
 const ui=theme.fontSize?.base??14,c=theme.colors,v=palette(c);
 useEffect(()=>{
  if(!skills)return;
  if(!valid||(!agentId&&(!cwd||!provider||!model))){set([]);select(undefined);status(tr("请重新打开目标会话。","Reopen the target chat."));return}
  let live=true;set([]);select(initial?.entry);status(tr("正在读取技能与命令…","Loading skills and commands…"));
  const unavailable=()=>{if(live)status(tr("暂时无法获取命令。仍可使用办公模板。","Commands unavailable. Templates still work."))};
  const timer=setTimeout(()=>{unavailable();live=false},10000);
  void (async()=>{
    // 0.22 forwards options to listCommands. draftConfig is present in the
    // daemon protocol but not yet in the plugin handle's narrower types.
    const handle=api.agents.ref(agentId??"folio-draft-"+crypto.randomUUID());
    if(typeof handle.commands!=="function")return unavailable();
    const options={requestId:crypto.randomUUID(),draftConfig:{provider,cwd,model}};
    const r=await handle.commands(agentId?undefined:options);
    if(!live)return;
    if(r.error)return unavailable();
    const list=choices(r.commands);
    set(list);status(list.length?"":tr("当前助手没有报告可用技能或命令。","No skills or commands reported by this agent."));
  })().catch(unavailable).finally(()=>clearTimeout(timer));
  return ()=>{live=false;clearTimeout(timer)};
 },[skills,valid,provider,rev,agentId,cwd,model,api]);
 const field={fontSize:ui,lineHeight:ui*1.5,color:v.ink,backgroundColor:v.canvas,borderRadius:10,padding:10,minHeight:46};
 function button(label:string,action:()=>void,sub="",primary=false,key=label,icon="",title=label){
  if(icon)return <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} onPress={action}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:12,minHeight:46,padding:10,borderRadius:9,backgroundColor:pressed?v.soft:"transparent"})}>
    <Icon name={icon} size={ui+3} color={v.muted}/>
    <View style={{flex:1,gap:3}}>
     <Text style={{fontSize:ui,lineHeight:Math.ceil(ui*1.4),color:v.ink}}>{title}</Text>
     {!!sub&&<Text style={{fontSize:uiSize(theme,13),color:v.muted,lineHeight:Math.ceil(ui*1.4)}} numberOfLines={2}>{sub}</Text>}
    </View>
    <Icon name="ChevronRight" size={ui} color={v.muted}/>
  </Pressable>;
  return <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} onPress={action}
   style={({pressed})=>({minHeight:46,justifyContent:"center",alignItems:primary?"center":"flex-start",padding:9,borderRadius:9,backgroundColor:primary?v.accent:pressed?v.soft:"transparent"})}>
   <Text style={{fontSize:ui,lineHeight:ui*1.45,color:primary?v.onAccent:v.emphasis,fontWeight:"600"}}>{label}</Text>
   {!!sub&&<Text style={{fontSize:ui-1,lineHeight:ui*1.45,color:c.foregroundMuted}} numberOfLines={2}>{sub}</Text>}
  </Pressable>
 }
 // Keep quick prompts local to the picker, out of the host slash-command registry.
 const templates=[...localizedTemplates(english()),
   {name:"folio-summary",title:tr("整理要点","Summarize"),text:tr("请整理要点、结论和待确认事项。","Summarize key points, decisions and open questions.")+"\n$ARGUMENTS"},
   {name:"folio-plan",title:tr("拆分任务","Break down a task"),text:tr("请拆分任务，列出每一步的目标、所需资料和预期成果。","Break this task into steps with goals, required materials and expected results.")+"\n$ARGUMENTS"}
 ];
 const built=templates.find(t=>t.name===chosen?.name);
 const filtered=items.filter(t=>(t.name+" "+(t.description||"")).toLowerCase().includes(query.trim().toLowerCase()));

 let preview="",error="";
 if(chosen)try{
   preview=skills?commandDraft(chosen.name,arg,draft):appendDraft(draft,templateText(built!,arg,english()));
 }catch(e){error=String((e as Error).message)}
 const apply=()=>{
   if(!chosen||!preview||error)
    return warn(tr("对话或草稿有变化，请重新打开工具。","The chat or draft changed. Reopen tools."));
   if(draft.trimStart().startsWith("/"))return warn(tr("草稿里已有命令，请先处理原命令。","Finish the existing command first."));
   if(!agentId&&preview.length>12000)return warn(tr("草稿超过 12000 字，请先精简。","Shorten your draft to 12,000 characters."));
   try{if(!insert(preview,draft,skills?commandDraft(chosen.name,arg,"").trim():undefined,chosen))warn(tr("请重新打开工具。","Please reopen tools."))}catch{warn(tr("未能写入草稿，请重新打开工具。","Could not insert text. Reopen tools."))}
 };
 const local=skills&&valid&&folder?records(workspace?.metadata??{},skillKey,instruction).filter(s=>s.enabled&&s.title.toLowerCase().includes(query.trim().toLowerCase())):[];
 if(manage&&valid&&folder)return <WorkspaceSkills key={folder} theme={theme} folder={folder} initial={manage==="list"?undefined:manage} back={()=>open(undefined)} draft={draft} insert={insert}/>;
 return <View style={{width:dialog?"100%":326,maxWidth:"100%",padding:dialog?0:10,gap:dialog?12:5}}>
   {(!dialog||chosen)&&button(chosen?tr("返回列表","Back to list"):tr("返回工具","Back to tools"),()=>{if(!chosen)return back();select(undefined);edit("");warn("")})}
   {(!dialog||chosen)&&<Text style={{fontWeight:"600",fontSize:ui+1,color:v.ink}}>{chosen?(skills?"/"+chosen.name:built?.title):skills?tr("技能与命令 · ","Skills and commands · ")+(provider??tr("当前助手","Current agent")):tr("办公模板","Templates")}</Text>}
   {!chosen&&skills&&<TextInput accessibilityLabel={tr("搜索技能与命令","Search skills and commands")} placeholder={tr("输入名称或关键词","Name or keyword")} placeholderTextColor={c.foregroundMuted} style={{...field,borderWidth:1,borderColor:v.line}} value={query} onChangeText={search}/>}
   <ScrollView keyboardShouldPersistTaps="handled" key={chosen?.name??"list"} style={{maxHeight:dialog?theme.fontSize?.base&&theme.fontSize.base>=18?275:320:chosen?232:265}} contentContainerStyle={{gap:4,padding:3}}>
    {chosen?<View style={{gap:12}}>
     {!!chosen.description&&<Text style={{fontSize:ui,color:v.ink}}>{chosen.description}</Text>}
     <TextInput accessibilityLabel={tr("填写要求","Instructions")} value={arg} onChangeText={edit} multiline maxLength={4000} style={{...field,borderWidth:1,borderColor:v.line,maxHeight:95}} placeholderTextColor={c.foregroundMuted}
       placeholder={chosen.argumentHint||(chosen.name==="folio-compare"?tr("两个标题用空格隔开，含空格时加英文引号","Separate titles with a space. Quote multi-word titles."):tr("补充要求（可选）","Extra instructions (optional)"))}/>
     <View style={{gap:6,backgroundColor:c.surface2,padding:12,borderRadius:10}}>
       <Text style={{fontSize:ui,color:v.muted}}>{tr("草稿预览","Draft preview")}</Text>
       <Text selectable style={{fontSize:ui,color:v.ink,lineHeight:ui*1.55}}>{error||preview}</Text>
     </View>
    </View>:skills?<>
     {valid&&folder&&button(tr("工作区技能","Workspace skills"),()=>open("list"),tr("管理或导入 SKILL.md","Manage or import SKILL.md"),false,"local","Folder")}
     {local.map(s=>button(s.title,()=>open(s.id),tr("工作区 · 文字说明","Workspace · Instructions"),false,s.id,"Sparkles"))}
     <Text style={{fontSize:uiSize(theme,13),color:v.muted,padding:8}}>{tr("助手提供 · ","Provided by ")+provider}</Text>
     {!!state&&<Text accessibilityLiveRegion="polite" style={{fontSize:ui,color:c.foregroundMuted}}>{state}</Text>}
     {!state&&!local.length&&!filtered.length&&<Text style={{fontSize:ui,color:v.ink}}>{tr("没有匹配项","No matches")}</Text>}
     {filtered.map(t=>button(entryLabel(t)+" /"+t.name,()=>select(t),[entryLabel(t),t.description].filter(Boolean).join(" · "),false,JSON.stringify([t.kind,t.name]),t.kind==="command"?"Terminal":"Sparkles",t.name.replace(/^skill:/,"")))}
    </>:templates.map(t=>button(t.title,()=>select({name:t.name}),"",false,t.name,"FileText"))}
   </ScrollView>
   {skills&&!chosen&&<View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:8,borderTopWidth:1,borderTopColor:v.line}}>
     {button(tr("刷新列表","Refresh"),()=>reload(r=>r+1))}
     {manual&&button(tr("手动指定技能","Enter skill name"),manual)}
   </View>}
   <Text accessibilityLiveRegion="polite" style={{fontSize:ui-1,lineHeight:ui*1.45,color:c.foregroundMuted}}>{warning||(chosen?skills?tr("命令放在草稿开头。确认后在输入框发送。","Commands go first. Review and send from the composer."):tr("保留原草稿和引用，发送前可修改。","Draft and quotes preserved. Edit before sending."):skills?(provider??"")+" · "+tr("原生命令随助手变化。","Native commands vary by agent."):tr("也可在空白输入框输入对应命令。","You can also type a command in an empty composer."))}</Text>
   {chosen&&button(tr("放入输入框","Insert into chat"),apply,"",true)}
 </View>
}
