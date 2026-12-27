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
import {FileMark} from "./file-mark";
import {draftId,readDraft,saveDraft,sentDraft} from "./drafts";
import { palette } from "./visual";
import {prepareChat} from "./chat-handoff";
import {DraftPanel} from "./command-panel";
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
import { conversationTitle, creationKey, taskPrompt, validateRefs } from "./launch";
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
  const pref = useDefaultModel(host.id),
    manual = useRef(false);
  const lock = useRef(false),
    serial = useRef(0),
    attempt = useRef<{ signature: string; key: string } | undefined>(undefined);
  useEffect(()=>{if(!space&&spaces.length===1)setSpace(spaces[0].id)},[space,spaces]);
  const w = spaces.find((s) => s.id === space && s.hostId === host.id);
  const snapshot = useWorkspace(w ?? "");
  const directory = snapshot?.directory || "";
  const layout=useWorkspaceLayout(space);
  const filesKey=attachmentKey(space===draftFolder?draft:"",directory);
  const [refs,setRefs]=useState(()=>({key:filesKey,items:initialRefs??readFiles(filesKey)}));
  const selected=refs.key===filesKey?refs.items:readFiles(filesKey);
  const pick=(value:React.SetStateAction<Hit[]>)=>{
    const items=typeof value==="function"?value(selected):value;
    saveFiles(filesKey,items);
    setRefs({key:filesKey,items});
  };
  const {data:listing}=useCatalog(space,menu==="files"?directory:null);
  const browse:Hit[]=(listing?.paths??[]).filter(path=>path.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map(path=>({path,location:"",excerpt:""}));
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
  }, [pref, providers, busy, created]);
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
    (!skill || /^[\w.:/-]{1,100}$/.test(skill));
  const valid=configured&&!!text.trim();
  async function execute(action?:"upload"|"skills") {
    if (!(action?configured:valid) || !w || !snapshot || !navigation || lock.current || created)
      return;
    lock.current = true;
    setBusy(true);
    fail("");
    show("");
    let started=false;
    try {
      if(action)validateRefs(selected);
      const prompt =
        (action&&!text.trim()?"":taskPrompt(text, action?[]:selected, skill,english())) +
        (office && !legacy ? (route==="external"?tr("\n优先使用已授权的第三方工具，保留原件。","\nPrefer authorized third-party tools. Keep originals."):tr("\n优先使用内置办公工具，保留原件。","\nPrefer built-in office tools. Keep originals.")) : "") +
        (office && legacy ? "\n\n" + (route==="external"?externalInstruction+"\n\n"+externalOfficeInstruction:workInstruction+"\n\n"+officeInstruction) : "");
      const config = { provider: provider + "/" + model };
      const handle = api.workspaces.ref(w);
      const current = await handle.refresh();
      if (
        !current?.workspaceDirectory ||
        current.workspaceDirectory !== snapshot.directory
      )
        throw Error(tr("文件夹已变化","Folder changed"));
      if(continuation&&selected.some(item=>item.path===continuation.path)){
        const file=await verify({workspace:w.id,path:continuation.path,op:"check",expected:continuation.version}).catch(()=>null);
        if(file?.status!=="ready"){fail(tr("未发送。文件已变化或无法核对，请重新审阅。","Not sent. The file changed or could not be verified. Review it again."));return}
      }
      for(const m of planDraft?.materials??[]){
        if(!selected.some(x=>x.path===m.path))continue;
        const check=await verify({workspace:w.id,path:m.path,expected:m.version,op:"check"}).catch(()=>null);
        if(check?.status!=="ready"){fail(tr("材料已变化，请返回任务重新选择。","The reference changed. Return to the task to select it again."));return}
      }
      const signature = JSON.stringify([
        w.id,
        current.workspaceDirectory,
        config,action,selected,prompt,
      ]);
      if (attempt.current?.signature !== signature)
        attempt.current = { signature, key: creationKey() };
      const agent = await handle.agents.create({
        config,
        ...(action?{}:{prompt}),
        ...(office ? { metadata: { "folio.office": true, "folio.route":route, "folio.guide":legacy?0:1 } } : {}),
        idempotencyKey: attempt.current.key,
        title: conversationTitle(text,planDraft)||undefined,
      });
      started=true;markRecovered(false);
      if(action){
        prepareChat(JSON.stringify([host.id,w.id,agent.id]),{action,provider,prompt:prompt.trim(),draft,text,filesKey,refs:selected,directory});
      }else{
        sentDraft(draft,text);
        if(readFiles(filesKey)===selected)saveFiles(filesKey,[]);
      }
      setCreated(agent.id);
      await planDraft?.created(agent.id);
      navigation.openAgent({ agentId: agent.id, serverId: host.id });
    } catch(e) {
      fail(started?tr("任务已创建，请点击打开对话，勿重复发送。","Task created. Open chat without resending."):startupAdvice(e));
    } finally {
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
    setSkill("");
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
  const title=menu==="plus"?tr("添加附件和工具","Attachments and tools"):menu==="files"?shortcuts[0].title():menu==="templates"?shortcuts[1].title():menu==="skill"?shortcuts[2].title():menu==="workspace"?tr("选择工作区","Choose workspace"):tr("选择模型","Choose model");
  const transfer=banner&&!planDraft&&!continuation&&!lockedWorkspace&&typeof document!=="undefined";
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
  function start(action:"upload"|"skills"){
    if(!w)return show("workspace");
    if(!configured)return show("model");
    void execute(action);
  }
  const next=!w?tr("请先选择工作区","Choose a workspace first"):!configured?tr("请先选择模型","Choose a model first"):tr("打开新对话，保留草稿，不自动发送","Open a new chat with your draft, without sending");
  return (
    <View style={{ marginTop:banner?4:0,marginBottom: banner?14:36, gap: 10 }}>
      <View
        style={{
          borderWidth: 1,
          borderColor: focused?c.foregroundMuted:v.line,
          borderRadius: 15,

          backgroundColor: c.surface1,
          padding: compact?9:12,
          gap: 7,
        }}
      >
        {!!selected.length && (
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            {selected.map((r) => (
              <View key={r.path} style={{maxWidth:"100%",flexDirection:"row",alignItems:"center",backgroundColor:c.surface2,borderRadius:8,borderLeftWidth:3,borderLeftColor:v.muted}}>
                <Pressable accessibilityRole="button" accessibilityLabel={tr("预览 ","Preview ")+r.path} onPress={()=>preview(r)}
                  style={{flexShrink:1,minHeight:40,flexDirection:"row",gap:7,alignItems:"center",paddingLeft:10}}>
                  <FileMark path={r.path} theme={theme} compact/>
                  <View style={{flexShrink:1}}>
                    <Text numberOfLines={1} ellipsizeMode="middle" style={{color:v.ink,fontSize:uiSize(theme,14)}}>{r.path.split("/").pop()}</Text>
                    <Text numberOfLines={1} style={muted}>{workspaceLabel(snapshot)+"/"+r.path.slice(0,r.path.lastIndexOf("/")+1)}</Text>
                    {!!r.excerpt&&<Text numberOfLines={2} style={muted}>{r.excerpt}</Text>}
                  </View>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={tr("移除 ","Remove ")+r.path} disabled={busy||!!created}
                  style={{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"}} onPress={()=>pick(list=>list.filter(x=>x.path!==r.path))}>
                  <Icon name="X" size={15} color={v.muted}/>
                </Pressable>
              </View>
            ))}
          </View>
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
        {!!skill&&btn(tr("技能 · ","Skill · ")+skill,()=>show("skill"),busy||!!created)}
        {!!menu&&<Modal title={title} open onOpenChange={opened=>{if(!opened)show("")}}>
          <Modal.Content>
          {menu==="plus"&&<View style={{gap:3}}>
            {transfer&&tool("Paperclip",tr("上传文件或图片","Upload files or images"),()=>start("upload"),next)}
            {tool(shortcuts[0].icon,shortcuts[0].title(),()=>show(w?"files":"workspace"),w?tr("从当前工作区选择","Choose from this workspace"):tr("先选择工作区","Choose a workspace first"))}
            {tool(shortcuts[1].icon,shortcuts[1].title(),()=>show("templates"))}
            {tool(shortcuts[2].icon,shortcuts[2].title(),()=>show("skill"))}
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
          {validDefault(pref,providers)&&btn(tr("使用默认模型","Use default model"),()=>{
            manual.current=false;if(provider!==pref!.provider)setSkill("");setProvider(pref!.provider);setModel(pref!.model);show("");
          })}
          {btn(tr("重新检测","Check again"),()=>refresh(n=>n+1),loading)}
          </View>
        </>}
        {menu === "skill" && (
          <View style={{ gap: 5 }}>
            {transfer&&tool("Sparkles",tr("在新对话中选择技能或命令","Choose skills or commands in a new chat"),()=>start("skills"),next)}
            <Text style={muted}>
              {tr("输入助手已安装的技能名，作为执行偏好。实际加载由助手决定。","Enter an installed skill as a preference. The agent controls loading.")}</Text>
            <TextInput
              value={skill}
              onChangeText={setSkill}
              placeholder={tr("技能名称（可留空）","Skill name (optional)")}
              placeholderTextColor={c.foregroundMuted}
              maxLength={100}
              style={{ ...chip, color: c.foreground }}
            />
            {btn(tr("完成","Done"),()=>show(""))}
          </View>
        )}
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
                      {r.path.split("/").pop()}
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
        {(!!selected.length||!!lockedWorkspace||!spaces.length)&&<Text style={muted}>{!spaces.length?tr("请选择工作区以添加文件夹。","Choose Select folder below for instructions."):lockedWorkspace?tr("新对话将收到所选资料路径，不继承原对话或授权。","Only selected references are included. Chat history and permissions stay separate."):tr("将发送文件路径和已选摘录。","Includes file paths and selected excerpts.")}</Text>}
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
