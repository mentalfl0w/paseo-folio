import {EndpointPanel} from "./endpoint-panel";
import {connectionConfig,endpoints,type Endpoint} from "./endpoints";
import {Recall,takeQuery,revealMessage,type RecallView} from "./recall";
import {WorkspacePrefs} from "./workspace-prefs";
import {modelKey,modelSchema,workspaceNote,contextText,sourceText,type MemoryHit} from "../shared/recall";
import {shelf} from "./shelf";
import {mapShelf,anchorKey} from "./locations";
import {sentKey} from "../shared/attachment";
import {cardWidth,fileKind,formatSize,groupFiles} from "./attachment-layout";
import {AttachmentView,Thumbnail} from "./attachment-view";
import {bindFiles} from "./file-events";
import {workspaceLabel} from "./folder-order";
import {documentTarget} from "./reader-target";
import {useCatalog} from "./use-catalog";
import {useWorkspaceLayout} from "@getpaseo/plugin/client";
import {attachmentKey,readFiles,saveFiles} from "./drafts";
import {modelLabel} from "./discovery";
import {discover,startupAdvice} from "./discovery";
import {place} from "./lang";
import {tr,english} from "./lang";
import {reviewRpc} from "../shared/review";
import {uiSize,leading} from "./visual";
import {draftId,readDraft,saveDraft,sentDraft} from "./drafts";
import { palette } from "./visual";
import {addLocal,localFiles,remember,uploadLocal,type LocalFile} from "./local-files";
import {uploadRpc} from "../shared/upload";
import type {Entry} from "./commands";
import {DraftPanel,entryLabel} from "./command-panel";
import {shortcuts} from "./attachment-menu";
import {ModelPicker} from "./model-picker";
import { Icon,ProviderIcon,Modal,TextInput,ScrollView } from "@getpaseo/plugin/client/ui";
import type { Route } from "../shared/capability";
import { workInstruction, externalInstruction } from "../shared/work-instruction";
import { officeInstruction, externalOfficeInstruction } from "../shared/office-instruction";
import { useDefaultModel } from "./model-manager";
import { validDefault } from "./model-preference";
import React, { useEffect, useState, useRef } from "react";
import { View, Text, type TextInput as NativeInput, Pressable } from "react-native";
import {
  usePaseo,
  useWorkspace,
  useRpc,
  type WorkspaceRef,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
import { available, models, type Provider } from "./readiness";
import { searchRpc, type Hit, type Result } from "../shared/search";
import { conversationTitle, creationKey, taskPrompt, validSkill } from "./launch";
// Keep references in memory only, like local file drafts.
const pastDrafts=new Map<string,MemoryHit>();
type Props = Pick<PluginScreenProps, "host" | "theme" | "navigation"> & {
  spaces: readonly WorkspaceRef[];
  compact?: boolean;
  banner?: boolean;
  focusId?:string;
  draftFolder?:string;
  initialRefs?: Hit[];
  planDraft?:{title:string;step?:string;text:string;materials:import("../shared/plan").Material[];created:(id:string)=>Promise<void>};
  continuation?:{path:string;version:string;text:string};
  lockedWorkspace?: {id:string; directory:string};
};
function WorkspaceName({
  refValue,
  theme,
}: {
  refValue: WorkspaceRef;
  theme: Props["theme"];
}) {
  const w = useWorkspace(refValue);
  return (
    <View style={{ gap: 2, minWidth: 0 }}>
      <Text
        numberOfLines={1}
        style={{
          color: theme.colors.foreground,
          fontSize:uiSize(theme,14),
          fontWeight: "500",
        }}
      >
        {workspaceLabel(w) || refValue.id}
      </Text>
      <Text
        numberOfLines={1}
        style={{ fontSize:uiSize(theme,12), color: theme.colors.foregroundMuted }}
      >
        {w?.directory || w?.projectDisplayName || ""}
      </Text>
    </View>
  );
}
export function LaunchTask({
  host,
  theme,
  navigation,
  spaces,
  initialRefs,continuation,planDraft,
  compact, banner, focusId, draftFolder,
  lockedWorkspace,
}: Props) {
  const api = usePaseo(),
    run = useRpc(searchRpc),
    c = theme.colors, v = palette(c);
  const [space, setSpace] = useState(lockedWorkspace?.id ?? (spaces.length === 1 ? spaces[0].id : "")),
    [providers, setProviders] = useState<Provider[]>([]),
    [provider, setProvider] = useState(""),
    [model, setModel] = useState(""),
    [loading, wait] = useState(true),
    [revision, refresh] = useState(0);
  const [catalogError,setCatalogError]=useState(false);
  const [focused,focus]=useState(false);
  const input=useRef<NativeInput>(null);
  const verify=useRpc(reviewRpc);
  const draft=draftId(host.id,draftFolder);
  useEffect(()=>{
    if(!focusId)return;
    const frame=requestAnimationFrame(()=>input.current?.focus());
    return ()=>cancelAnimationFrame(frame);
  },[focusId]);
  const [recovered,markRecovered]=useState(()=>!!readDraft(draft));
  const [text, type] = useState(()=>readDraft(draft)||planDraft?.text||continuation?.text||""),

    [query, setQuery] = useState(""),
    [result, setResult] = useState<Result>(),
    [searching, setSearching] = useState(false),
    [searchError, setSearchError] = useState(""),
    [menu, show] = useState(""),
    [skill, setSkill] = useState(""),
    [office, setOffice] = useState(false),
    [advanced,setAdvanced]=useState(false),
    [legacy, setLegacy] = useState(false),
    [route,setRoute]=useState<Route>("builtin"),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [created, setCreated] = useState("");
  // After resizing, Paseo's hidden measuring textarea may still have desktop
  // width. Restore the page offset when the bottom sheet returns focus.
  const offset=useRef<number|undefined>(undefined);
  const menuOpen=!!menu;
  useEffect(()=>{
    if(!banner||typeof window==="undefined")return;
    if(menuOpen){offset.current=window.scrollX;return}
    const x=offset.current;
    if(x===undefined)return;
    offset.current=undefined;
    const frame=requestAnimationFrame(()=>{
      if(window.scrollX!==x&&input.current)window.scrollTo(x,window.scrollY);
    });
    return ()=>cancelAnimationFrame(frame);
  },[menuOpen,banner]);
  const globalPref = useDefaultModel(host.id),
    manual = useRef(false);
  const lock = useRef(false),
    serial = useRef(0),
    attempt = useRef<{ signature: string; key: string } | undefined>(undefined);
  useEffect(()=>{if(!space&&spaces.length===1)setSpace(spaces[0].id)},[space,spaces]);
  const w = spaces.find((s) => s.id === space && s.hostId === host.id);
  const snapshot = useWorkspace(w ?? "");
  const stored=snapshot?.metadata[modelKey];
  const pref=React.useMemo(()=>modelSchema.safeParse(stored).data??globalPref,[stored,globalPref]);
  useEffect(()=>{manual.current=false},[host.id,space]);
  const directory = snapshot?.directory || "";
  const layout=useWorkspaceLayout(space);
  const filesKey=attachmentKey(space===draftFolder?draft:"",directory);
  const home=!!banner&&!planDraft&&!continuation&&!lockedWorkspace;
  const localKey=home&&directory?JSON.stringify([host.id,space,directory]):"";
  const sendFile=useRpc(uploadRpc);
  const [uploading,progress]=useState(0);
  const historyView=React.useMemo(()=>({current:undefined as RecallView|undefined}),[localKey,menu,focusId]);
  const [historyQuery,setHistoryQuery]=useState("");
  const [citation,setCitation]=useState(()=>({key:localKey,hit:pastDrafts.get(localKey)}));
  function cite(hit?:MemoryHit){
    if(hit&&localKey)pastDrafts.set(localKey,hit);else pastDrafts.delete(localKey);
    if(pastDrafts.size>20)pastDrafts.delete(pastDrafts.keys().next().value!);
    setCitation({key:localKey,hit});
  }
  const [omitted,omit]=useState("");
  const note=localKey&&omitted!==localKey?workspaceNote(snapshot?.metadata):"";
  const quote=citation.key===localKey?citation.hit:pastDrafts.get(localKey);
  useEffect(()=>{
    if(!home||!w)return;
    const term=takeQuery(host.id,w.id);
    if(term){setHistoryQuery(term);show("history")}
  },[home,host.id,space,!!w,focusId]);
  function openOriginal(hit:MemoryHit){
    show("");navigation?.openAgent({agentId:hit.agent,serverId:host.id});revealMessage(hit);
  }
  const [local,update]=useState(()=>({key:localKey,items:localFiles(localKey)}));
  const uploads=localKey?(local.key===localKey?local.items:localFiles(localKey)):[];
  const [chosen,choose]=useState<{scope:string;command:string;entry:Entry;arg:string}>();
  const scope=JSON.stringify([localKey,space,directory,provider,model]);
  const [linked,link]=useState<{scope:string;items:Endpoint[]}>();
  const connections=linked?.scope===scope?linked.items:[];
  useEffect(()=>link(undefined),[scope]);
  const command=chosen?.scope===scope?chosen.command:"";
  useEffect(()=>{choose(undefined)},[scope]);
  function keep(items:LocalFile[]){
    remember(localKey,items);update({key:localKey,items});
  }
  const [view,inspect]=useState<number>();
  const [drag,highlight]=useState(false);
  const [expanded,expand]=useState(false);
  const zone=useRef<View>(null);
  function addFiles(files:File[]){
    if(!localKey||busy||created||lock.current)return;
    try{
      if(!files.length)throw Error(tr("请选择文件，不能拖入文件夹。","Choose files, not folders."));
      keep(addLocal(localFiles(localKey),files));fail("");
    }catch(e){fail((e as Error).message)}
  }
  useEffect(()=>{inspect(undefined);highlight(false);expand(false)},[localKey]);
  useEffect(()=>{
    if(!localKey||!zone.current||typeof document==="undefined"||busy||created||menu||view!==undefined)return;
    return bindFiles(zone.current as unknown as HTMLElement,addFiles,highlight);
  },[localKey,busy,created,menu,view]);
  function attach(){
    if(!localKey)return show("workspace");
    const picker=document.createElement("input");
    picker.type="file";picker.multiple=true;
    picker.onchange=()=>{
      if(picker.files?.length)addFiles(Array.from(picker.files));
    };
    show("");picker.click();
  }
  const [refs,setRefs]=useState(()=>({key:filesKey,items:initialRefs??readFiles(filesKey)}));
  const selected=refs.key===filesKey?refs.items:readFiles(filesKey);
  const count=uploads.length+selected.length;
  const group=groupFiles(count,compact);
  const showCards=!group||expanded;
  const pick=(value:React.SetStateAction<Hit[]>)=>{
    const items=typeof value==="function"?value(selected):value;
    saveFiles(filesKey,items);
    setRefs({key:filesKey,items});
  };
  const {data:listing}=useCatalog(space,menu==="files"?directory:null);
  const pinned=new Set(shelf(snapshot?.metadata??{}).pins.map(mapShelf(snapshot?.metadata[anchorKey],listing)));
  const browse:Hit[]=(listing?.paths??[]).filter(path=>path.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a,b)=>Number(pinned.has(b))-Number(pinned.has(a))).map(path=>({path,location:"",excerpt:""}));
  function preview(r:Hit){
    if(!w||!directory)return;
    try{
      layout.open({...documentTarget(r.path),params:{path:r.path,...(/^第 (\d+) 行$/.test(r.location)||/^Line (\d+)$/.test(r.location)?{lineStart:Number(r.location.match(/\d+/)?.[0])}:{})}},{placement:{type:"focused"}});
      navigation?.openWorkspace({workspaceId:w.id,serverId:host.id});
    }catch{fail(tr("无法预览，请检查文件位置。","Unable to preview. Check the file location."))}
  }
  const prior = useRef({ space, directory: lockedWorkspace?.directory ?? directory });
  useEffect(() => {
    if (lockedWorkspace && !directory) return;
    if (
      prior.current.space !== space ||
      prior.current.directory !== directory
    ) {
      prior.current = { space, directory };
      ++serial.current;
      setRefs({key:filesKey,items:readFiles(filesKey)});
      setResult(undefined);
      setSearching(false);
    }
  }, [space, directory, lockedWorkspace]);
  const ready = providers.filter((p) => available(p) && models(p).length);
  const active = ready.find((p) => p.provider === provider);
  const options = active ? models(active) : [];
  const modelValid = options.some((m) => m.id === model);
  useEffect(() => {
    if (manual.current || busy || created) return;
    if (validDefault(pref, providers)) {
      setProvider(pref!.provider);
      setModel(pref!.model);
    } else {
      setProvider("");
      setModel("");
    }
  }, [pref, providers, busy, created,space,host.id]);
  useEffect(() => {
    let live = true;
    wait(true);
    setCatalogError(false);
    setProviders([]);
    (async () => {
      try {
        if (revision) await api.providers.refresh();
        const entries=await discover(api.providers,()=>live);
        if (live) setProviders(entries);
      } catch {
        if(live)setCatalogError(true);
      } finally {
        if (live) wait(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [host.id, api, revision]);
  const muted = { fontSize:uiSize(theme,13), color: c.foregroundMuted, lineHeight:leading(theme,19) };
  const chip = { minHeight:36,justifyContent:"center" as const,
    backgroundColor: c.surface1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
  };
  const btn = (
    label: string,
    fn: () => void,
    disabled = false,
    primary = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || busy}
      onPress={fn}
      style={{
        ...chip,
        ...(compact ? {paddingHorizontal:7,minHeight:44} : {}),
        maxWidth:"100%",backgroundColor:primary?v.solid:c.surface1,
        borderWidth: 0,
        flexDirection: "row", gap: 6, alignItems: "center",
        opacity: disabled || busy ? 0.55 : 1,
      }}
    >
      {/^(工作区|选择文件夹|Workspace|Choose folder)/.test(label)&&<Icon name="Folder" size={14} color={c.foregroundMuted}/>}
      <Text style={{fontSize:uiSize(theme,14),flexShrink:1,color:primary?v.onSolid:c.foreground,fontWeight:primary?"600":"400"}}>
        {label.replace(/^(工作区|Workspace) · /,"")}
      </Text>
      {/^(工作区|选择文件夹|Workspace|Choose folder)/.test(label)&&<Icon name="ChevronDown" size={13} color={c.foregroundMuted}/>}
    </Pressable>
  );
  function switchSpace(id: string) {
    if (lockedWorkspace) return;
    if (space !== id) {
      ++serial.current;
      setSpace(id);
      pick([]);
      setResult(undefined);
      setSearching(false);
      setQuery("");
      setSearchError("");
    }
    show("");
  }
  async function search() {
    if (!w || !query.trim() || searching) return;
    const n = ++serial.current;
    setSearching(true);
    setResult(undefined);
    setSearchError("");
    try {
      const data = await run({ workspace: w.id, query: query.trim() });
      if (n === serial.current) setResult(data);
    } catch {
      if (n === serial.current) setSearchError(tr("未能检索资料，请稍后重试。","Search failed. Retry later."));
    } finally {
      if (n === serial.current) setSearching(false);
    }
  }
  const configured =
    !!w &&
    !!snapshot?.directory &&
    (!lockedWorkspace || (w.id === lockedWorkspace.id && directory === lockedWorkspace.directory)) &&
    (!selected.length ||
      (prior.current.space === space &&
        prior.current.directory === directory)) &&
    !!active &&
    modelValid &&
    (!skill || validSkill(skill));
  const valid=configured&&!!(text.trim()||command);
  async function execute() {
    if (!valid || !w || !snapshot || !navigation || lock.current || created)
      return;
    lock.current = true;
    setBusy(true);
    fail("");
    show("");
    let started=false;
    try {
      const body=[command,text.trim()].filter(Boolean).join(" ");
      const prompt =
        taskPrompt(body,selected,command?"":skill,english()) + contextText(note,quote,english()) +
        (office && !legacy ? (route==="external"?tr("\n优先使用已授权的第三方工具，保留原件。","\nPrefer authorized third-party tools. Keep originals."):tr("\n优先使用内置办公工具，保留原件。","\nPrefer built-in office tools. Keep originals.")) : "") +
        (office && legacy ? "\n\n" + (route==="external"?externalInstruction+"\n\n"+externalOfficeInstruction:workInstruction+"\n\n"+officeInstruction) : "");
      const config = { provider: provider + "/" + model,...connectionConfig(connections) };
      const handle = api.workspaces.ref(w);
      const current = await handle.refresh();
      if (
        !current?.workspaceDirectory ||
        current.workspaceDirectory !== snapshot.directory
      )
        throw Error(tr("文件夹已变化","Folder changed"));
      if(connections.some(t=>!endpoints(current.metadata??{}).some(r=>r.name===t.name&&r.url===t.url))){
        fail(tr("连接已变化，请重新选择。","Connection changed. Select it again."));return;
      }
      if(continuation&&selected.some(item=>item.path===continuation.path)){
        const file=await verify({workspace:w.id,path:continuation.path,op:"check",expected:continuation.version}).catch(()=>null);
        if(file?.status!=="ready"){fail(tr("未发送。文件已变化或无法核对，请重新审阅。","Not sent. The file changed or could not be verified. Review it again."));return}
      }
      for(const m of planDraft?.materials??[]){
        if(!selected.some(x=>x.path===m.path))continue;
        const check=await verify({workspace:w.id,path:m.path,expected:m.version,op:"check"}).catch(()=>null);
        if(check?.status!=="ready"){fail(tr("材料已变化，请返回任务重新选择。","The reference changed. Return to the task to select it again."));return}
      }
      let attachments;
      try{attachments=await uploadLocal(uploads,sendFile,progress)}
      catch{fail(tr("上传失败，草稿和附件已保留。请检查文件后重试。","Upload failed. Your draft and files are still here. Check the files and retry."));return}
      const signature = JSON.stringify([
        w.id,
        current.workspaceDirectory,
        config,attachments,selected,prompt,
      ]);
      if (attempt.current?.signature !== signature)
        attempt.current = { signature, key: creationKey() };
      const agent = await handle.agents.create({
        config,
        prompt,...(attachments.length?{attachments}:{}),
        ...(office||attachments.length||connections.length?{metadata:{
          ...(connections.length?{"folio.mcp.names":connections.map(r=>"folio_"+r.name.toLowerCase())}:{}),
          ...(office?{"folio.office":true,"folio.route":route,"folio.guide":legacy?0:1}:{}),
          ...(attachments.length?{[sentKey]:attachments.map(({id,fileName,size})=>({id,fileName,size}))}:{}),
        }}:{}),
        idempotencyKey: attempt.current.key,
        title: conversationTitle(text||command,planDraft)||undefined,
      });
      started=true;markRecovered(false);
      sentDraft(draft,text);
      if(readFiles(filesKey)===selected)saveFiles(filesKey,[]);
      cite(undefined);omit("");link(undefined);
      if(localFiles(localKey)===uploads)keep([]);
      choose(undefined);
      setCreated(agent.id);
      await planDraft?.created(agent.id);
      navigation.openAgent({ agentId: agent.id, serverId: host.id });
    } catch(e) {
      fail(started?tr("任务已创建，请点击打开对话，勿重复发送。","Task created. Open chat without resending."):startupAdvice(e));
    } finally {
      progress(0);
      lock.current = false;
      setBusy(false);
    }
  }
  function reset() {
    manual.current = false;
    if (validDefault(pref, providers)) {
      setProvider(pref!.provider);
      setModel(pref!.model);
    } else {
      setProvider("");
      setModel("");
    }
    saveDraft(draft,"");
    type("");
    pick([]);
    keep([]);choose(undefined);setSkill("");
    setOffice(false);setLegacy(false);setAdvanced(false);
    setRoute("builtin");
    setCreated("");
    fail("");
    attempt.current = undefined;
  }
  const toggle = (key: string) => show(menu === key ? "" : key);
  const inlineAgent=(banner||!!lockedWorkspace)&&spaces.length===1;
  const selectedModel=modelLabel(provider,options.find(m=>m.id===model)??{id:model});
  const ui=uiSize(theme,14);
  const title=menu==="mcp"?tr("外部连接 · MCP","Connections · MCP"):menu==="history"||menu==="quoted"?shortcuts[3].title():menu==="manual"?tr("手动指定技能","Enter skill name"):menu==="plus"?tr("添加附件和工具","Attachments and tools"):menu==="files"?shortcuts[0].title():menu==="templates"?shortcuts[1].title():menu==="skill"?shortcuts[2].title():menu==="workspace"?tr("选择工作区","Choose workspace"):tr("选择模型","Choose model");

  function tool(icon:string,label:string,run:()=>void,hint=""){
    return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:12,padding:10,minHeight:46,borderRadius:9,backgroundColor:pressed?c.surface2:"transparent"})}>
      <Icon name={icon} size={ui+3} color={v.muted}/>
      <View style={{flex:1,gap:3}}>
        <Text style={{color:v.ink,fontSize:ui}}>{label}</Text>
        {!!hint&&<Text style={muted}>{hint}</Text>}
      </View>
      <Icon name="ChevronRight" size={ui} color={v.muted}/>
    </Pressable>
  }
  function card(key:string,path:string,detail:string,remove:()=>void,ref?:Hit,index?:number,action?:()=>void,symbol?:string){
    const local=index!==undefined?uploads[index].file:undefined;
    const body=<View style={{paddingVertical:6,minHeight:50,flexDirection:"row",gap:8,alignItems:"center",paddingLeft:10,flexShrink:1}}>
      {local&&local.size<=8*1024*1024&&/^image\/(png|jpeg|gif|bmp|webp)$/.test(local.type)?<Thumbnail file={local}/>:<Icon name={symbol??(action?chosen?.entry.kind==="command"?"Terminal":"Sparkles":ref?"Quote":"FileText")} size={ui+2} color={v.muted}/>}
      <View style={{flexShrink:1}}>
        <Text numberOfLines={1} ellipsizeMode="middle" style={{color:v.ink,fontSize:ui,lineHeight:Math.ceil(ui*1.35)}}>{action?path:path.split("/").pop()}</Text>
        <Text numberOfLines={1} ellipsizeMode="middle" style={muted}>{detail}</Text>
        {!!ref?.excerpt&&ref.location!=="文件名"&&<Text numberOfLines={2} style={muted}>{ref.excerpt}</Text>}
      </View>
    </View>;
    return <View key={key} style={{maxWidth:"100%",width:compact?"100%":cardWidth(ui),flexDirection:"row",alignItems:"center",backgroundColor:v.soft,borderRadius:9,borderWidth:1,borderColor:v.line,borderLeftWidth:3,borderLeftColor:v.muted}}>
      <Pressable accessibilityRole="button" accessibilityLabel={(action&&!symbol?tr("编辑 ","Edit "):tr("预览 ","Preview "))+path} disabled={!!action&&(busy||!!created)} style={{flex:1}} onPress={action??(()=>ref?preview(ref):inspect(index))}>{body}</Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={action&&!symbol?(command?tr("移除命令","Remove command"):tr("移除技能","Remove skill")):tr("移除 ","Remove ")+path} disabled={busy||!!created}
        style={{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"}} onPress={remove}>
        <Icon name="X" size={16} color={v.muted}/>
      </Pressable>
    </View>;
  }
  return (
    <View style={{ marginTop:banner?4:0,marginBottom: banner?14:36, gap: 10 }}>
      {view!==undefined&&uploads[view]&&<AttachmentView items={uploads.map(u=>u.file)} index={view} theme={theme} close={()=>inspect(undefined)}/>}
      <View ref={zone} collapsable={false} testID="folio-drop-zone"
        style={{
          borderWidth: 1,
          borderColor: drag?v.ink:focused?c.foregroundMuted:v.line,
          borderRadius: 15,

          backgroundColor: c.surface1,
          padding: compact?9:12,
          gap: 7,
        }}
      >
        {drag&&<Text accessibilityLiveRegion="polite" style={{fontSize:ui,color:v.ink,padding:10,backgroundColor:v.soft}}>{tr("松开添加附件","Drop to attach")}</Text>}
        {group&&<Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>expand(!expanded)}
          style={{alignSelf:"flex-start",flexDirection:"row",gap:8,paddingHorizontal:10,alignItems:"center",minHeight:44,borderRadius:10,backgroundColor:v.soft}}>
          <Icon name="Paperclip" size={ui+1} color={v.muted}/>
          <Text style={{fontSize:ui,color:v.ink}}>{count+tr(" 个附件"," attachments")}</Text>
          <Icon name={expanded?"ChevronUp":"ChevronDown"} size={ui} color={v.muted}/>
        </Pressable>}
        {!!(connections.length||quote||note||command||skill||(showCards&&count)) && (
          <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={{maxHeight:2*Math.max(52,14+Math.ceil(ui*1.35)+leading(theme,19))+8}} contentContainerStyle={{flexDirection:"row",alignItems:"center",gap:8,flexWrap:"wrap"}}>
            {connections.map(r=>card("mcp-"+r.name,r.name,"MCP · "+r.url,()=>link({scope,items:connections.filter(t=>t.name!==r.name)}),undefined,undefined,()=>show("mcp"),"Plug"))}
            {!!note&&card("note",tr("工作区说明","Workspace instructions"),note,()=>omit(localKey),undefined,undefined,()=>show("prefs"),"Notebook")}
            {!!quote&&card("past",tr("历史对话","Past chat"),quote.title,()=>cite(undefined),undefined,undefined,()=>show("quoted"),"History")}
            {!!command&&chosen&&card("selected-command",chosen.entry.name.replace(/^skill:/,""),
              entryLabel(chosen.entry)+" · "+(chosen.arg||provider),()=>choose(undefined),undefined,undefined,()=>show("skill"))}
            {!!skill&&card("manual-skill",skill,tr("技能","Skill")+" · "+provider,()=>setSkill(""),undefined,undefined,()=>show("manual"))}
            {showCards&&uploads.map(({id,file},i)=>card(id,file.name,(fileKind(file.name)??tr("文件","File"))+" · "+formatSize(file.size),()=>keep(uploads.filter(u=>u.id!==id)),undefined,i))}
            {showCards&&selected.map(r=>card(r.path,r.path,workspaceLabel(snapshot)+"/"+r.path.slice(0,r.path.lastIndexOf("/")+1),()=>pick(list=>list.filter(x=>x.path!==r.path)),r))}
          </ScrollView>
        )}
        <TextInput
          ref={input} accessibilityLabel={tr("办公任务","Task prompt")}
          placeholder={tr("描述任务，或添加文件一起讨论…","Describe a task or attach files to discuss…")} onFocus={()=>focus(true)} onBlur={()=>focus(false)}
          placeholderTextColor={c.foregroundMuted}
          multiline
          value={text}
          onChangeText={value=>{markRecovered(false);type(value);saveDraft(draft,value)}}
          maxLength={12000}
          editable={!busy && !created}
          style={{
            ...(focusId?{outlineWidth:0}:{}),
            fontSize:(theme.fontSize?.content??15),
            minHeight: Math.max(62,Math.ceil((theme.fontSize?.content??15)*3.6)),maxHeight:240,padding:6,lineHeight:Math.ceil((theme.fontSize?.content??15)*1.5),
            color: c.foreground,
            textAlignVertical: "top",
          }}
        />
        {recovered&&!created&&!!text&&<Text accessibilityLiveRegion="polite" style={{...muted,color:v.muted}}>{tr("草稿已恢复。请核对附件和权限。","Draft restored. Check attachments and permissions.")}</Text>}
        <View
          style={{
            flexDirection: "row",
            gap: 6,
            flexWrap: created?"wrap":"nowrap",
            alignItems: "flex-end",
            paddingTop:4,
          }}
        >
          {!created&&<>
          <Pressable accessibilityRole="button" accessibilityLabel={tr("添加附件","Add attachment")} accessibilityState={{expanded:menu==="plus"}} disabled={busy} onPress={()=>show("plus")}
            style={({pressed})=>({width:44,height:44,alignItems:"center",justifyContent:"center",borderRadius:22,backgroundColor:pressed?c.surface2:"transparent"})}>
            <Icon name="Plus" color={v.ink} size={ui+5}/>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tr("选择模型","Choose model")} disabled={busy||loading} onPress={()=>show("model")}
            style={({pressed})=>({flexDirection:"row",gap:6,alignItems:"center",paddingHorizontal:4,minHeight:44,maxWidth:"48%",flexShrink:1,borderRadius:9,backgroundColor:pressed?c.surface2:"transparent"})}>
            {active?<ProviderIcon provider={provider} hostId={host.id} size={ui+2} color={v.muted}/>:<Icon name="Bot" size={ui+2} color={v.muted}/>}
            <Text numberOfLines={1} ellipsizeMode="middle" style={{color:v.ink,fontSize:ui,flexShrink:1}}>{loading?tr("加载中…","Loading…"):active&&modelValid?selectedModel:tr("选择模型","Choose model")}</Text>
            <Icon name="ChevronDown" size={ui} color={v.muted}/>
          </Pressable>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={tr("处理文件","File access")} accessibilityState={{checked:office}} disabled={busy} onPress={()=>setOffice(!office)}
            style={{flexDirection:"row",alignItems:"center",justifyContent:"center",minWidth:44,minHeight:44,paddingHorizontal:6,gap:6,borderRadius:9,backgroundColor:office?v.soft:"transparent"}}>
            <Icon name={office?"ShieldCheck":"Shield"} size={ui+2} color={office?v.emphasis:v.muted}/>
            {!compact&&<Text style={{fontSize:ui,color:office?v.ink:v.muted}}>{tr("允许处理文件","Allow file access")}</Text>}
          </Pressable>
          <View style={{flex:1}}/>
          </>}
          {created ? (
            <View style={{ flexDirection: "row", gap: 6 }}>
              {btn(tr("打开对话","Open chat"), () =>
                navigation?.openAgent({ agentId: created, serverId: host.id }),
              )}
              {btn(tr("新任务","New task"), reset, false, true)}
            </View>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={tr("发送","Send")} accessibilityState={{busy,disabled:busy||!valid||!navigation}}
              disabled={busy||!valid||!navigation} onPress={()=>void execute()} style={{height:44,width:44,justifyContent:"center",alignItems:"center"}}>
              <View style={{height:36,width:36,borderRadius:18,alignItems:"center",justifyContent:"center",backgroundColor:valid?v.solid:c.surface2}}>
                <Icon name={busy?"Loader":"ArrowUp"} size={19} color={valid?v.onSolid:v.muted}/>
              </View>
            </Pressable>
          )}
        </View>
        {!!uploading&&<Text style={muted} accessibilityLiveRegion="polite">{tr("正在上传","Uploading")} {uploading}/{uploads.length}</Text>}
        {office && (
          <View style={{gap:6}}>
            <Pressable accessibilityRole="button" accessibilityState={{expanded:advanced}} onPress={()=>setAdvanced(!advanced)} style={{flexDirection:"row",alignItems:"center",gap:8,paddingVertical:6}}>
              <Text style={{...muted,flex:1}}>{tr("请求启用办公工具，实际可用范围由助手和主机决定。","Request office tools. Availability depends on the agent and host.")}</Text>
              <Text style={muted}>{advanced?tr("收起","Collapse"):legacy?tr("兼容模式","Compatibility mode"):route==="external"?tr("第三方优先","Prefer plugins"):tr("选项","Options")}</Text>
              <Icon name={advanced?"ChevronUp":"ChevronDown"} size={14} color={c.foregroundMuted}/>
            </Pressable>
            {advanced&&<><View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
              {btn(tr("内置优先","Prefer built-in"),()=>setRoute("builtin"),!!created,route==="builtin")}
              {btn(tr("第三方优先","Prefer plugins"),()=>setRoute("external"),!!created,route==="external")}
            </View>
            <Pressable accessibilityRole="checkbox" accessibilityState={{checked:legacy}} onPress={()=>setLegacy(!legacy)} disabled={!!created||busy} style={{flexDirection:"row",alignItems:"center",gap:6,paddingVertical:4}}>
              <Icon name={legacy?"SquareCheck":"Square"} size={15} color={c.foregroundMuted}/>
              <Text style={muted}>{tr("兼容模式 · 将完整工具说明放入消息（仅旧助手需要）","Compatibility · Include full tool instructions for older agents")}</Text>
            </Pressable>
            <Text style={muted}>{route==="external"?tr("第三方工具优先，内置工具后备。","Use plugins first, then built-in tools."):tr("内置检索、读取与 Office 生成优先。","Prefer built-in search, reading and Office tools.")} {tr("仅按已授予的权限访问当前文件夹。","Use only granted permissions in this folder.")}</Text></>}
          </View>
        )}
        {menu==="prefs"&&w&&<WorkspacePrefs theme={theme} folder={w} close={()=>show("")}/>}
        {!!menu&&menu!=="prefs"&&<Modal title={title} open onOpenChange={opened=>{if(!opened)show("")}}>
          <Modal.Content>
          {menu==="mcp"&&w&&<EndpointPanel key={scope} folder={space} theme={theme} selected={connections} apply={items=>{link({scope,items});show("")}}/>}
          {menu==="history"&&w&&<Recall view={historyView} key={space} workspace={space} theme={theme} initial={historyQuery} open={navigation?openOriginal:undefined}
            quote={hit=>{cite(hit);show("");return true}}/>}
          {menu==="quoted"&&quote&&<View style={{gap:12}}>
            <ScrollView style={{maxHeight:320}}><Text selectable style={{color:v.ink,fontSize:ui,lineHeight:Math.ceil(ui*1.55)}}>{sourceText(quote,english())}</Text></ScrollView>
            {navigation&&btn(tr("打开原对话","Open chat"),()=>openOriginal(quote))}
          </View>}
          {menu==="plus"&&<View style={{gap:3}}>
            {home&&typeof document!=="undefined"&&tool("Paperclip",tr("上传文件或图片","Upload files or images"),attach,localKey?tr("发送时上传，每份不超过 25 MB","Upload on send · Up to 25 MB each"):tr("先选择工作区","Choose a workspace first"))}
            {tool(shortcuts[0].icon,shortcuts[0].title(),()=>show(w?"files":"workspace"),w?tr("从当前工作区选择","Choose from this workspace"):tr("先选择工作区","Choose a workspace first"))}
            {tool(shortcuts[1].icon,shortcuts[1].title(),()=>show("templates"))}
            {tool(shortcuts[2].icon,shortcuts[2].title(),()=>show("skill"))}
            {configured&&tool("Plug",tr("外部连接 · MCP","Connections · MCP"),()=>show("mcp"))}
            {home&&tool(shortcuts[3].icon,shortcuts[3].title(),()=>{setHistoryQuery("");show(localKey?"history":"workspace")})}
          </View>}
          {menu==="templates"&&<DraftPanel theme={theme} back={()=>show("plus")} draft={text} insert={value=>{
            type(value);markRecovered(false);saveDraft(draft,value);show("");requestAnimationFrame(()=>input.current?.focus());return true;
          }}/>}
          {menu === "workspace" && (
          <View style={{ gap: 5 }}>
            {spaces.length ? (
              spaces.map((s) => (
                <Pressable
                  key={s.key}
                  accessibilityRole="button"
                  onPress={() => switchSpace(s.id)}
                  style={{
                    ...chip,
                    backgroundColor:
                      s.id === space ? c.surface2 : "transparent",
                  }}
                >
                  <WorkspaceName refValue={s} theme={theme} />
                </Pressable>
              ))
            ) : (
              <Text style={muted}>{tr("请用侧栏的「＋」打开工作文件夹。","Open a folder with + in the sidebar.")}</Text>
            )}
          </View>
        )}
        {menu==="model"&&<>
          <ModelPicker ready={ready} theme={theme} provider={provider} model={model} hostId={host.id} choose={(id,m)=>{
            manual.current=true;if(provider!==id)setSkill("");setProvider(id);setModel(m);show("");
          }}/>
          <View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>
          {home&&w&&active&&modelValid&&btn(tr("设为工作区默认","Set as workspace default"),()=>{
            void api.workspaces.ref(w).setMetadata({[modelKey]:{provider,model}}).then(()=>{manual.current=false;show("")}).catch(()=>{show("");fail(tr("未能保存默认模型","Could not save default model"))});
          })}
          {validDefault(pref,providers)&&btn(tr("使用默认模型","Use default model"),()=>{
            manual.current=false;if(provider!==pref!.provider)setSkill("");setProvider(pref!.provider);setModel(pref!.model);show("");
          })}
          {btn(tr("重新检测","Check again"),()=>refresh(n=>n+1),loading)}
          </View>
        </>}
        {menu === "skill" && (
          <View style={{ gap: 5 }}>
            {configured&&<DraftPanel folder={space} key={scope} theme={theme} skills initial={command?chosen:undefined} manual={()=>show("manual")} cwd={directory} model={model} provider={provider} draft={text} back={()=>show("plus")} insert={(next,original,value,entry)=>{
              if(!entry&&!value&&original===text){type(next);markRecovered(false);saveDraft(draft,next);show("");return true}
              if(!value||!entry||original!==text)return false;
              choose({scope,command:value,entry,arg:value.slice(entry.name.length+1).trim()});setSkill("");show("");requestAnimationFrame(()=>input.current?.focus());return true;
            }}/>}
            {!configured&&btn(w?tr("选择模型","Choose model"):tr("选择工作区","Choose workspace"),()=>show(w?"model":"workspace"))}
            {!configured&&btn(tr("手动指定技能","Enter skill name"),()=>show("manual"))}
          </View>
        )}
        {menu==="manual"&&<View style={{gap:10}}>
            <Text style={muted}>
              {tr("输入助手已安装的技能名，作为执行偏好。实际加载由助手决定。","Enter an installed skill as a preference. The agent controls loading.")}</Text>
            <TextInput
              accessibilityLabel={tr("技能名称","Skill name")} value={skill}
              onChangeText={value=>{choose(undefined);setSkill(value)}}
              placeholder={tr("技能名称（可留空）","Skill name (optional)")}
              placeholderTextColor={c.foregroundMuted}
              maxLength={100}
              style={{ ...chip, color: c.foreground }}
            />
            {!!skill&&!validSkill(skill)&&<Text style={muted}>{tr("技能名称不能含空格。","Enter a skill name without spaces.")}</Text>}
            {btn(tr("完成","Done"),()=>show(""))}
          </View>}
        {menu === "files" && (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <TextInput
                accessibilityLabel={tr("查找任务资料","Find files")}
                value={query}
                onChangeText={(v) => {
                  ++serial.current;
                  setQuery(v);
                  setResult(undefined);
                  setSearching(false);
                }}
                placeholder={tr("在当前文件夹搜索文件名或正文","Search names or content in this folder")}
                placeholderTextColor={c.foregroundMuted}
                maxLength={100}
                onSubmitEditing={() => void search()}
                style={{ ...chip, fontSize:uiSize(theme,14), flex: 1, minWidth: 0, color: c.foreground }}
              />
              {btn(
                searching ? tr("搜索中","Searching") : tr("查找","Find"),
                () => void search(),
                searching || !query.trim(),
              )}
            </View>
            {!result&&!searching&&!browse.length&&<Text style={muted}>{listing===undefined?tr("正在读取…","Loading…"):listing===null?tr("暂时无法列出文件","Files unavailable"):tr("没有匹配的文件，可搜索正文。","No matching files. Try searching contents.")}</Text>}
            {!!searchError && <Text style={muted}>{searchError}</Text>}
            {result && (
              <Text style={muted}>
                {tr("找到","Found")}{result.hits.length} {tr("份","files")}{result.partial ? tr(" · 已达扫描上限"," · Scan limit reached") : ""}
                {result.skipped ? tr(" · 有文件未完整解析"," · Partial results") : ""}
              </Text>
            )}
            <ScrollView
              nestedScrollEnabled
              style={{ maxHeight: 220 }}
              contentContainerStyle={{ gap: 5 }}
            >
              {(result?.hits??browse).map((r) => {
                const checked = selected.some((x) => x.path === r.path);
                return (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={r.path}
                    accessibilityState={{ checked }}
                    key={r.path}
                    disabled={!checked && selected.length >= 8}
                    onPress={() =>
                      pick((v) =>
                        checked
                          ? v.filter((x) => x.path !== r.path)
                          : [...v, r],
                      )
                    }
                    style={chip}
                  >
                    <Text style={{ fontSize:uiSize(theme,15), color: c.foreground, fontWeight: "500" }}>
                      {checked ? "✓ " : "＋ "}
                      {pinned.has(r.path)&&tr("收藏 · ","Pinned · ")}{r.path.split("/").pop()}
                    </Text>
                    {r.path.includes("/")&&<Text numberOfLines={2} style={muted}>{r.path.slice(0,r.path.lastIndexOf("/"))}</Text>}
                    {!!r.excerpt&&r.location!=="文件名"&&<Text numberOfLines={2} style={muted}>{place(r.location)} · {r.excerpt}</Text>}
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text style={muted}>
              {tr("可选 8 份资料。原文件保留在当前文件夹。","Select up to 8 files. Originals stay here.")}</Text>
            {btn(tr("完成选择","Done"), () => show(""))}
          </View>
        )}
          </Modal.Content>
        </Modal>}
        {(!!selected.length||!!lockedWorkspace||!spaces.length)&&<Text style={muted}>{!spaces.length?tr("请选择工作区以添加文件夹。","Choose Select folder below for instructions."):lockedWorkspace?tr("新对话将收到所选资料路径，不继承原对话或授权。","Only selected references are included. Chat history and permissions stay separate."):uploads.length?tr("本地文件将上传，工作区文件仅引用路径和所选摘录。","Local files upload on send. Workspace references include paths and selected excerpts only."):tr("将发送文件路径和已选摘录。","Includes file paths and selected excerpts.")}</Text>}
        {!!text.trim()&&!loading&&!created&&!menu&&!!spaces.length&&(!w||ready.length>0&&!catalogError&&(!active||!modelValid)&&(manual.current||!pref||validDefault(pref,providers)))&&<Text style={muted}>{!w?tr("请选择存放资料的文件夹。","Choose a folder for your files."):!active?tr("请选择助手。","Choose an agent."):tr("请为这个助手选择模型。","Choose a model for this agent.")}</Text>}
        {!loading&&!created&&!menu&&(catalogError||!ready.length||(!manual.current&&!!pref&&!validDefault(pref,providers)))&&<View style={{flexDirection:"row",alignItems:"center",gap:10,flexWrap:"wrap"}}>
          <Text accessibilityLiveRegion="polite" style={{...muted,flexGrow:1,flexBasis:195,color:v.muted}}>{catalogError?tr("无法读取助手列表，草稿已保留。","Agent list unavailable. Draft kept."):!ready.length?tr("暂无可用模型，可先浏览文件。","No models available. You can still browse files."):tr("默认模型暂不可用，请手动选择。","Default unavailable. Choose a model manually.")}</Text>
          {btn(tr("重新检测","Check again"),()=>refresh(x=>x+1))}
        </View>}
        {!!error && (
          <Text
            accessibilityLiveRegion="polite"
            style={{ ...muted, color:v.light?"#93421F":"#FFC591" }}
          >
            {error}
          </Text>
        )}
      </View>
        {!inlineAgent&&<View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:6,marginBottom:2,justifyContent:"space-between"}}>
          {!(banner&&spaces.length===1)&&btn(
            snapshot
              ? tr("工作区 · ","Workspace · ") + (workspaceLabel(snapshot) || space)
              : tr("选择文件夹","Choose folder"),
            () => toggle("workspace"),
            !!created || !!lockedWorkspace || spaces.length===1,
          )}
        </View>}
    </View>
  );
}
