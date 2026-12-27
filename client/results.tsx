import {workspaceLabel} from "./folder-order";
import {tr} from "./lang";
import {deliveries,deliveryKey} from "../shared/deliveries";
import {Deliveries} from "./deliveries";
import {documentTarget} from "./reader-target";
import {uiSize,leading} from "./visual";
import {useCatalog} from "./use-catalog";
import {locate} from "./locations";
import {catalogRpc} from "../shared/catalog";
import {useRpc} from "@getpaseo/plugin/client";
import {FileMark} from "./file-mark";
import {VersionPanel} from "./version-panel";
import {returning,remember,forget} from "./browse-state";
import {revisionChains} from "../shared/lineage";
import {manualRecords} from "../shared/manual-copy";
import { palette } from "./visual";
import { resultKey as key } from "./turns";
import { LaunchTask } from "./launch-task";
import { handoffRefs } from "./launch";
import { parseSource, type Source } from "./provenance";
import React, { useState } from "react";
import { Text, View, Pressable } from "react-native";
import {
  useWorkspace,
  useWorkspaces,
  usePaseo,
  useWorkspaceLayout,
  useAgent,
  useComposers,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { officePath } from "./reply-files";

type Base = Pick<PluginScreenProps, "theme" | "navigation" | "host">;
import {records,type Origin} from "./result-records";
export {records} from "./result-records";
export function Collect({
  workspace,
  agent,
  paths,
  source,
  theme,
}: {
  workspace: string;
  agent: string;
  paths: string[];
  source: Source;
  theme: Base["theme"];
}) {
  const api = usePaseo(),
    w = useWorkspace(workspace);
  const [busy, set] = useState(false),
    [error, fail] = useState(false);
  if (!w) return null;
  const targets = paths.filter(
    (p) =>
      !w.metadata[key(agent, p, source.turn)] &&
      parseSource(
        (w.metadata[key(agent, p)] as { source?: unknown } | undefined)?.source,
        p,
      )?.turn !== source.turn,
  );
  if (!targets.length || paths.length === 1) return null;
  return (
    <Pressable
      disabled={busy}
      accessibilityRole="button"
      onPress={async () => {
        set(true);
        fail(false);
        try {
          await api.workspaces
            .ref(w.ref)
            .setMetadata(
              Object.fromEntries(
                targets.map((p) => [
                  key(agent, p, source.turn),
                  { agent, path: p, origin: "writes", source, at: Date.now() },
                ]),
              ),
            );
        } catch {
          fail(true);
        } finally {
          set(false);
        }
      }}
    >
      <Text
        style={{
          color: theme.colors.foreground,
          fontSize:uiSize(theme,14),
          fontWeight: "600",
        }}
      >
        {busy
          ? tr("正在保存…","Saving…")
          : error
            ? tr("保存失败，点此重试","Save failed. Click to retry.")
            : tr("收录本轮产出（","Track outputs (") + targets.length + tr("）",")")}
      </Text>
    </Pressable>
  );
}
export function FileLine({
  delivery=false,
  blocked,
  compact = false,
  showCollection = !compact,
  onOpen,
  subtitle,
  field: stored,
  source = null,
  theme,
  workspace,
  agent,
  path,
  origin,
  navigate,
}: {
  delivery?:boolean;
  blocked?: boolean;
  compact?: boolean;
  showCollection?: boolean;
  onOpen?: () => void;
  subtitle?: string;
  field?: string;
  source?: Source | null;
  theme: Base["theme"];
  workspace: string;
  agent: string;
  path: string;
  origin: Origin;
  navigate: () => void;
}) {
  const api = usePaseo(),
    layout = useWorkspaceLayout(workspace),
    w = useWorkspace(workspace);
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  const c = theme.colors,
    ext = path.split(".").pop()?.toLowerCase(),
    table = ext === "csv" || ext === "xlsx";
  const oldKey = key(agent, path);
  const field =
      stored ??
      (source &&
      parseSource(
        (w?.metadata[oldKey] as { source?: unknown } | undefined)?.source,
        path,
      )?.turn === source.turn
        ? oldKey
        : key(agent, path, source?.turn)),
    saved = !!w?.metadata[field];
  const color = table
    ? "#208560"
    : ext === "pdf" || ext === "pptx"
      ? "#c15f41"
      : "#467bd4";
  async function change() {
    if (!w || busy) return;
    set(true);
    fail("");
    try {
      await api.workspaces.ref(w.ref).setMetadata({
        [field]: saved ? null : { agent, path, origin, source, at: Date.now() },
      });
    } catch {
      fail(tr("保存失败，请检查连接","Save failed. Check connection."));
    } finally {
      set(false);
    }
  }
  return (
    <View style={compact?{flex:1,minWidth:0}:undefined}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: compact ? 2 : 9,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("打开 ","Open ") + path}
          style={{
            flex: 1,
            flexDirection: "row",
            gap: 10,
            alignItems: "center",
          }}
          onPress={() => {
            try {
              if (onOpen) return onOpen();
              layout.open(
                documentTarget(path),
                { placement: { type: "focused" } },
              );
              navigate();
            } catch {
              fail(tr("无法打开文件","Cannot open file"));
            }
          }}
        >
          {delivery?<FileMark path={path} theme={theme}/>:<>          <View
            style={{
              padding: compact?8:10,
              borderRadius: 7,
              backgroundColor: color + "16",
            }}
          >
            <Icon
              name={table ? "Table2" : "FileText"}
              color={color}
              size={compact?18:21}
            />
          </View>
          </>}
          <View style={{ flex: 1, gap: 3 }}>
            {" "}
            <Text
              style={{
                fontSize: uiSize(theme,delivery?16:compact?14:15),
                color: c.foreground,
                fontWeight: delivery?"600":"500",
              }}
              numberOfLines={2}
            >
              {path}
            </Text>
            {subtitle && (
              <Text style={{ color: c.foregroundMuted, fontSize:uiSize(theme,12) }}>
                {subtitle}
              </Text>
            )}
          </View>{" "}
        </Pressable>
        {showCollection && <Pressable
          accessibilityRole="button"
          onPress={change}
          disabled={!w || busy || (blocked && !saved)}
          style={{
            borderRadius: 7,
            borderWidth: 1,
            borderColor: c.border,
            padding: 9,
          }}
        >
          <Text
            style={{
              fontSize:uiSize(theme,13),
              color: saved ? c.foregroundMuted : c.foreground,
            }}
          >
            {busy
              ? tr("保存中","Saving")
              : saved
                ? tr("移出成果","Untrack")
                : blocked
                  ? tr("不可收录","Cannot track")
                  : tr("加入成果","Track output")}
          </Text>
        </Pressable>}
      </View>
      {!!error && <Text style={{ color: c.foregroundMuted }}>{error}</Text>}
    </View>
  );
}
export function Results(props: Base & { folder?:string;term: string;find?:()=>void }) {
  const spaces = useWorkspaces({
    hosts: [props.host.id],
    where: (w) =>
      (!props.folder||props.folder===w.id)&&!w.background &&
      !w.archivingAt &&
      [...records(w.metadata),...manualRecords(w.metadata)].some((r) =>
        [workspaceLabel(w) || tr("工作区","Workspace"), r.path]
          .join(" ")
          .toLowerCase()
          .includes(props.term),
      ),
    orderBy: ["lastPromptAt", "desc"],
  });
  return (
    <View>
      {props.folder&&<Deliveries key={JSON.stringify([props.host.id,props.folder])} {...props} folder={props.folder}/>}
      {!spaces.length && !props.folder && <View style={{padding:26,alignItems:"center",gap:11,borderRadius:14,backgroundColor:props.theme.colors.surface1}}>
        <Icon name="Files" size={28} color={palette(props.theme.colors).emphasis}/>
        <Text style={{color:props.theme.colors.foreground,fontSize:uiSize(props.theme,16),fontWeight:"600"}}>{props.term?tr("没有匹配的文件","No matching files"):tr("暂无任务自动记录","No recorded outputs yet")}</Text>
        <Text style={{color:props.theme.colors.foregroundMuted,fontSize:uiSize(props.theme,14),lineHeight:leading(props.theme,22),textAlign:"center"}}>{props.term?tr("换个关键词，或在工作文件夹中查找。","Try another keyword or search the workspace."):tr("生成的文档和另存的副本会出现在这里。","Generated files and saved copies will appear here.")}</Text>
        {props.find&&<Pressable accessibilityRole="button" onPress={props.find} style={{backgroundColor:palette(props.theme.colors).accent,padding:11,borderRadius:9}}><Text style={{color:"#fff",fontWeight:"500"}}>{tr("在文件夹中查找","Search in folder")}</Text></Pressable>}
      </View>}
      {spaces.map((w) => (
        <Group key={w.key} {...props} id={w.id} scoped={!!props.folder} />
      ))}
    </View>
  );
}
function Group(props: Base & { id: string; term: string;scoped:boolean }) {
  const w = useWorkspace(props.id);
  const [wide,setWide]=useState(false);
  const layout=useWorkspaceLayout(props.id);
  const {data}=useCatalog(props.id,w?.hostId===props.host.id?w.directory:null);
  const [failed,fail]=useState(false);
  const [visit]=useState(()=>returning(props.host.id));
  const back=visit?.page===5&&visit.workspace===props.id&&visit.directory===w?.directory?visit:undefined;
  const [inline,arrange]=useState(false);
  const [showRecords,revealRecords]=useState(!!back);
  const [byName,sortByName]=useState(back?.byName??false);
  const [history,showHistory]=useState(back?.history??false);
  const [selected,select] = useState<string[]>(back?.paths??[]);
  const [draft,setDraft] = useState<{paths:string[];directory:string}|null>(null);
  if (!w || w.hostId !== props.host.id) return null;
  const name = workspaceLabel(w) || tr("工作区","Workspace");
  const all=[...records(w.metadata),...manualRecords(w.metadata)].map(r=>({...r,path:locate(data,r.path)}));
  const paths=selected.filter(p=>all.some(r=>r.path===p));
  const c=props.theme.colors,v=palette(c);
  const shown=all.filter(r=>(name+" "+r.path).toLowerCase().includes(props.term)).sort((a,b)=>b.at-a.at);
  if(byName)shown.sort((a,b)=>a.path.localeCompare(b.path,"zh-CN",{numeric:true}));
  const chains=revisionChains(w.metadata).map(group=>group.map(r=>({...r,path:locate(data,r.path)})));
  const ancestors=new Set(chains.flatMap(chain=>chain.slice(0,-1).map(r=>r.field)));
  const heads=new Map(chains.map(chain=>[chain[chain.length-1].field,chain]));
  const expanded=history||!!props.term;
  const visible=expanded?shown:shown.filter(r=>!ancestors.has(r.field));
  const hidden=shown.length-visible.length;
  const outside=paths.filter(path=>!visible.some(row=>row.path===path));
  const roomy=!expanded&&visible.length<=2;
  const bookmark=()=>remember({host:props.host.id,workspace:w.id,directory:w.directory,page:5,query:props.term,paths,byName,history});
  const open=(path:string)=>{
    try{
      bookmark();
      layout.open(documentTarget(path),{placement:{type:"focused"}});
      props.navigation?.openWorkspace({workspaceId:w.id,serverId:props.host.id});
    }catch{forget(props.host.id);fail(true)}
  };
  function toggle(path:string) {
    if(draft) return;
    select(v=>v.includes(path)?v.filter(p=>p!==path):v.length<8?[...v,path]:v);
  }
  const collapsible=props.scoped&&!props.term&&deliveries(w.metadata).length>0;
  const openRecords=!collapsible||showRecords||!!paths.length||!!draft;
  const toggleRecords=collapsible&&!paths.length&&!draft&&<Pressable accessibilityRole="button" accessibilityState={{expanded:openRecords}}
    onPress={()=>revealRecords(!showRecords)} style={{flexDirection:"row",alignItems:"center",gap:9,minHeight:46,paddingHorizontal:12}}>
    <Icon name={openRecords?"ChevronDown":"ChevronRight"} color={v.muted} size={16}/>
    <Text style={{fontSize:uiSize(props.theme,14),color:v.ink}}>{tr("任务记录与副本","Task files and copies")} · {shown.length}</Text>
  </Pressable>;
  if(!openRecords)return toggleRecords||null;
  return (
    <>{toggleRecords}<View onLayout={e=>{setWide(e.nativeEvent.layout.width>540);arrange(e.nativeEvent.layout.width>=710)}} style={{marginBottom:16,borderRadius:14,borderWidth:1,borderColor:v.line,backgroundColor:c.surface0,overflow:"hidden"}}>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8,paddingVertical:7,paddingHorizontal:13,backgroundColor:v.canvas,borderBottomWidth:1,borderColor:v.line}}>
        <View style={{flexDirection:"row",gap:8,alignItems:"center"}}><Icon name="Folder" size={16} color={v.ink}/><Text style={{fontSize:uiSize(props.theme,14),fontWeight:"600",color:c.foreground}}>{name}</Text><Text style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{visible.length} {tr("份","files")}{hidden?" · "+hidden+tr(" 份历史版本"," past versions"):""}</Text></View>
        <View style={{flexDirection:"row",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <Pressable accessibilityRole="button" accessibilityLabel={byName?tr("按时间排序","Sort by date"):tr("按名称排序","Sort by name")} onPress={()=>sortByName(!byName)} style={{flexDirection:"row",alignItems:"center",gap:5,paddingVertical:9}}>
          <Icon name="ArrowUpDown" size={15} color={v.emphasis}/><Text style={{fontSize:uiSize(props.theme,13),color:v.emphasis}}>{byName?tr("名称顺序","By name"):tr("最新在前","Newest first")}</Text>
        </Pressable>
        {!!chains.length&&!props.term&&<Pressable accessibilityRole="button" accessibilityState={{expanded:history}} onPress={()=>showHistory(!history)} style={{flexDirection:"row",alignItems:"center",gap:6,paddingVertical:9}}>
          <Icon name="History" size={16} color={v.ink}/><Text style={{fontSize:uiSize(props.theme,13),color:v.ink,fontWeight:"500"}}>{history?tr("仅看最新","Latest only"):tr("显示历史版本","Show history")}</Text>
        </Pressable>}
        {!!paths.length&&<Pressable accessibilityRole="button" disabled={!paths.length||!!draft||!w.directory}
          onPress={()=>setDraft({paths:[...paths],directory:w.directory})}
          style={{padding:8,borderRadius:7,backgroundColor:paths.length&&!draft?v.accent:c.surface1,flexDirection:"row",alignItems:"center",gap:6}}>
          <Icon name="ArrowRight" size={14} color={paths.length&&!draft?v.onAccent:c.foregroundMuted}/>
          <Text style={{fontSize:uiSize(props.theme,13),color:paths.length&&!draft?v.onAccent:c.foregroundMuted}}>{tr("交给助手","Send to agent")}{paths.length?" ("+paths.length+")":""}</Text>
        </Pressable>}
        </View>
      </View>
      {!draft&&outside.length>0&&<View style={{padding:12,gap:8,backgroundColor:v.tint}}>
        {outside.map(path=><Pressable key={path} accessibilityRole="button" accessibilityLabel={tr("取消选择 ","Deselect ")+path} onPress={()=>toggle(path)} style={{flexDirection:"row",alignItems:"center",gap:8}}>
          <Text style={{flex:1,color:v.ink,fontSize:uiSize(props.theme,13)}}>{tr("已选","Selected")}{path}</Text><Icon name="X" size={16} color={v.ink}/>
        </Pressable>)}
      </View>}
      {draft && <View style={{gap:8,padding:12,backgroundColor:v.canvas}}> 
        <View style={{flexDirection:"row",justifyContent:"space-between",gap:8,alignItems:"center"}}>
          <Text style={{flex:1,color:c.foregroundMuted,fontSize:uiSize(props.theme,13)}}>{tr("所选文件会作为新对话的参考资料。","Selected files will be referenced in a new chat.")}</Text>
          <Pressable accessibilityRole="button" onPress={()=>setDraft(null)}><Text style={{color:c.foreground,fontSize:uiSize(props.theme,13),padding:8}}>{tr("关闭草稿","Close draft")}</Text></Pressable>
        </View>
        <LaunchTask host={props.host} theme={props.theme} navigation={props.navigation}
          spaces={[w.ref]} initialRefs={handoffRefs(draft.paths)}
          lockedWorkspace={{id:w.id,directory:draft.directory}}/>
      </View>}
      {failed&&<Text style={{color:c.foregroundMuted,padding:12}}>{tr("文件无法打开，请检查文件是否还在原位置。","Check if the file is still in its original location.")}</Text>}
      {visible.map((r) => <View key={r.field} style={{padding:roomy&&wide?8:0,borderBottomWidth:1,borderColor:v.line}}>
        <View style={{flexDirection:inline?"row":"column",alignItems:inline?"center":"stretch"}}>
        <View style={{flex:inline?1:undefined,minWidth:0}}>
        {"mode" in r ? <ManualResult bookmark={bookmark} lineage={roomy&&!draft&&!paths.length?undefined:heads.get(r.field)} wide={wide} key={r.field} {...props} {...r} workspace={w.id} selected={paths.includes(r.path)} toggle={()=>toggle(r.path)} disabled={!!draft||(!paths.includes(r.path)&&paths.length>=8)}/> : (
          <Result bookmark={bookmark} roomy={roomy&&wide}
            key={r.field}
            {...props}
            {...r}
            workspace={w.id}
            wide={wide}
            lineage={roomy&&!draft&&!paths.length?undefined:heads.get(r.field)}
            name={name}
            selected={paths.includes(r.path)}
            selectResult={()=>toggle(r.path)}
            selectionDisabled={!!draft||(!paths.includes(r.path)&&paths.length>=8)}
          />
        )}
        </View>
        {roomy&&!draft&&!paths.length&&<View style={{padding:12,gap:15}}>
          <View style={{flexDirection:"row",gap:10,alignItems:"center",flexWrap:"wrap"}}>
            <Pressable accessibilityRole="button" accessibilityLabel={tr("查看文件 ","View file ")+r.path} onPress={()=>open(r.path)}
              style={{flexDirection:"row",alignItems:"center",gap:7,borderRadius:9,paddingHorizontal:10,paddingVertical:10,backgroundColor:c.surface0}}>
              <Icon name="ArrowUpRight" color={v.emphasis} size={16}/><Text style={{color:v.emphasis,fontSize:uiSize(props.theme,14),fontWeight:"500"}}>{tr("打开","Open")}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!w.directory} onPress={()=>setDraft({directory:w.directory,paths:[r.path]})}
              style={{flexDirection:"row",alignItems:"center",gap:7,borderRadius:9,paddingHorizontal:13,paddingVertical:10,backgroundColor:v.soft}}>
              <Icon name="Bot" size={16} color={v.emphasis}/><Text style={{color:v.emphasis,fontSize:uiSize(props.theme,14),fontWeight:"500"}}>{tr("交给助手","Send to agent")}</Text>
            </Pressable>
          </View>
        </View>}
        </View>
        {roomy&&!draft&&!paths.length&&heads.has(r.field)&&<View style={{padding:10}}>
          {heads.has(r.field)&&<VersionPanel theme={props.theme} workspace={w.id} chain={heads.get(r.field)!} open={open}/>}
        </View>}
      </View>)}
    </View></>
  );
}

type Lineage=ReturnType<typeof revisionChains>[number];
function VersionInfo({lineage,theme,workspace,host,navigation}:Base&{lineage?:Lineage;workspace:string}){
 const layout=useWorkspaceLayout(workspace),[failed,fail]=useState(false);
 if(!lineage)return null;
 const c=theme.colors;
 return <View style={{gap:5}}>
   <VersionPanel {...{workspace,theme,chain:lineage}} open={path=>{
    try{layout.open(documentTarget(path),{placement:{type:"focused"}});navigation?.openWorkspace({workspaceId:workspace,serverId:host.id});}catch{fail(true)}
   }}/>
   {failed&&<Text style={{color:c.foregroundMuted}}>{tr("无法打开文件","Cannot open file")}</Text>}
 </View>
}
function written(at:number){
 const d=new Date(at);
 return Number.isNaN(d.valueOf())?"":d.toLocaleString(tr("zh-CN","en-US"),{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
}
function Result(
  props: Base & {
    workspace: string;
    agent: string;
    path: string;
    origin: Origin;
    field: string;
    source: Source | null;
    name: string;
    at:number;
    wide:boolean;
    lineage?:Lineage;
    selected: boolean;
    bookmark:()=>void;roomy:boolean;
    selectResult: () => void;
    selectionDisabled: boolean;
  },
) {
  const layout = useWorkspaceLayout(props.workspace);
  const a = useAgent(props.agent),
    c = props.theme.colors;
  const [composer] = useComposers({ agentId: props.agent });
  const [notice, notify] = useState("");
  const [expanded, setExpanded]=useState(false);
  const [removing,setRemoving]=useState(false);
  const api=usePaseo(), w=useWorkspace(props.workspace),v=palette(c);
  const valid =
    a?.workspaceId === props.workspace && a.hostId === props.host.id;
  return (
    <View style={{paddingHorizontal:10,paddingVertical:11,borderBottomWidth:0,borderColor:v.line,gap:9,backgroundColor:props.selected?v.soft:c.surface0}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:10}}>
        <Pressable accessibilityRole="checkbox" aria-checked={props.selected} accessibilityLabel={tr("选择交接资料 ","Select handoff file ")+props.path}
          accessibilityState={{checked:props.selected,disabled:props.selectionDisabled}} disabled={props.selectionDisabled}
          onPress={props.selectResult} style={{width:35,height:42,alignItems:"center",justifyContent:"center",opacity:props.selectionDisabled?.5:1}}>
          <View style={{width:19,height:19,borderRadius:5,borderWidth:1.5,borderColor:props.selected?v.accent:c.foregroundMuted,backgroundColor:props.selected?v.accent:"transparent",alignItems:"center",justifyContent:"center"}}>
            {props.selected&&<Icon name="Check" size={13} color={v.onAccent}/>}
          </View>
        </Pressable>
        <FileLine {...props} compact delivery={props.roomy} subtitle={(props.origin==="writes"?(props.source?.parent?tr("助手修订","Agent revision"):tr("助手生成","Generated")):props.origin==="inputs"?tr("引用资料","Reference files"):tr("对话链接","Chat link"))+(props.lineage?tr(" · 共 "," · Total ")+props.lineage.length+tr(" 个版本"," versions"):"")}
          navigate={()=>{props.bookmark();props.navigation?.openWorkspace({workspaceId:props.workspace,serverId:props.host.id})}}/>
        {props.wide&&<Text style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{written(props.at)}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel={(expanded?tr("收起详情 ","Hide details "):tr("查看详情 ","View details "))+props.path}
          accessibilityState={{expanded}} onPress={()=>setExpanded(!expanded)} style={{flexDirection:"row",alignItems:"center",gap:4,paddingVertical:10,paddingHorizontal:4}}>
          <Text style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{tr("详情","Details")}</Text>
          <Icon name={expanded?"ChevronUp":"ChevronDown"} size={15} color={c.foregroundMuted}/>
        </Pressable>
      </View>
      {expanded&&<View style={{padding:12,borderRadius:7,backgroundColor:v.canvas,gap:7}}>
        <Text style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{tr("文件来源 ·","Source ·")}{written(props.at)}</Text>
      <VersionInfo {...props}/>
      {props.origin === "writes" &&
        props.source?.inputs.filter(input=>!props.lineage||input!==props.source?.parent).map((input) => (
          <Pressable
            key={input}
            accessibilityRole="button"
            onPress={() => {
              try {
                layout.open(
                  documentTarget(input),
                  { placement: { type: "focused" } },
                );
                props.navigation?.openWorkspace({
                  workspaceId: props.workspace,
                  serverId: props.host.id,
                });
              } catch {
                notify(tr("无法打开引用文件","Cannot open reference"));
              }
            }}
          >
            <Text
              style={{
                fontSize:uiSize(props.theme,13),
                color: c.foregroundMuted,
                paddingVertical: 4,
              }}
            >
              {input === props.source?.parent ? tr("修订自","Based on") : tr("请求引用","Request references")}　{input}{" "}
              →
            </Text>
          </Pressable>
        ))}
      {valid && a?.status!=="closed" && composer && (
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            const prefix =
              tr("请继续修改工作区文件 ","Continue editing workspace file ") +
              JSON.stringify(props.path) +
              tr("，保留原件并另存为新文件。修改要求：",". Keep the original and save a new copy. Changes:");
            if (!composer.prompt.includes(prefix))
              composer.setPrompt(
                composer.prompt + (composer.prompt ? "\n\n" : "") + prefix,
              );
            try {
              props.navigation?.openAgent({agentId:props.agent,serverId:props.host.id});
              await composer.focus();
            } catch {
              notify(tr("请打开来源对话检查草稿","Check the draft in the source chat."));
            }
          }}
        >
          <Text
            style={{ fontSize:uiSize(props.theme,14), color: c.foreground, paddingVertical: 7 }}
          >
            {tr("继续修改 →","Continue editing →")}</Text>
        </Pressable>
      )}

      <Pressable
        disabled={!valid}
        onPress={() =>
          props.navigation?.openAgent({
            agentId: props.agent,
            serverId: props.host.id,
          })
        }
      >
        <Text
          numberOfLines={2}
          style={{ color: c.foregroundMuted, fontSize:uiSize(props.theme,13), paddingVertical: 6 }}
        >
          {valid
            ? tr("来源对话　","Source chat　") + (a.title || a.provider) + " →"
            : tr("来源对话暂不可用","Source chat unavailable")}
        </Text>
      </Pressable>
        <Pressable accessibilityRole="button" disabled={!w||removing||!w.metadata[props.field]}
          onPress={async()=>{if(!w||removing||!w.metadata[props.field])return;setRemoving(true);notify("");try{await api.workspaces.ref(w.ref).setMetadata({[props.field]:null});}catch{notify(tr("未能移出成果，请检查连接","Cannot remove. Check your connection."));}finally{setRemoving(false);}}}
          style={{paddingVertical:6,alignSelf:"flex-start"}}>
          <Text style={{fontSize:uiSize(props.theme,13),color:c.foregroundMuted}}>{removing?tr("移出中…","Removing…"):tr("移出成果（保留原文件）","Untrack and keep file")}</Text>
        </Pressable>
        {!!notice&&<Text style={{color:c.foregroundMuted,fontSize:uiSize(props.theme,13)}}>{notice}</Text>}
      </View>}
    </View>
  );
}

function ManualResult(props:Base&{bookmark:()=>void;workspace:string;path:string;source:string;at:number;lineage?:Lineage;wide:boolean;mode:string;field:string;selected:boolean;toggle:()=>void;disabled:boolean}){
 const c=props.theme.colors,v=palette(c),layout=useWorkspaceLayout(props.workspace),api=usePaseo(),w=useWorkspace(props.workspace);
 const [error,setError]=useState(""),[busy,setBusy]=useState(false),[expanded,expand]=useState(false);
 const open=(path:string)=>{try{props.bookmark();layout.open(documentTarget(path),{placement:{type:"focused"}});props.navigation?.openWorkspace({workspaceId:props.workspace,serverId:props.host.id});}catch{setError(tr("无法打开文件","Cannot open file"));}};
 return <View style={{paddingHorizontal:10,paddingVertical:11,gap:7,borderBottomWidth:0,borderColor:v.line,backgroundColor:props.selected?v.soft:c.surface0}}>
  <View style={{flexDirection:"row",alignItems:"center",gap:10}}>
   <Pressable accessibilityRole="checkbox" aria-checked={props.selected} accessibilityLabel={tr("选择交接资料 ","Select handoff file ")+props.path} accessibilityState={{checked:props.selected,disabled:props.disabled}} disabled={props.disabled} onPress={props.toggle} style={{padding:8}}><View style={{width:19,height:19,borderRadius:5,borderWidth:1.5,borderColor:props.selected?v.accent:c.foregroundMuted,backgroundColor:props.selected?v.accent:"transparent",alignItems:"center",justifyContent:"center"}}>{props.selected&&<Icon name="Check" size={13} color={v.onAccent}/>}</View></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={tr("打开 ","Open ")+props.path} onPress={()=>open(props.path)} style={{flex:1,flexDirection:"row",alignItems:"center",gap:10}}>
    <View style={{padding:8,borderRadius:7,backgroundColor:v.tint}}><Icon name="FileText" size={18} color={v.ink}/></View><View style={{flex:1,gap:3}}><Text numberOfLines={2} style={{fontSize:uiSize(props.theme,14),fontWeight:"500",color:c.foreground}}>{props.path}</Text><Text style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{props.mode==="merge"?tr("已合并 · 人工确认","Merged · Reviewed"):tr("手动修订 · ","Manual edit · ")+(props.mode==="free"?tr("自由编辑","Edit"):props.mode==="review"?tr("审阅","Review"):tr("值编辑","Value edits"))}</Text></View>
   </Pressable>
   {props.wide&&<Text style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{written(props.at)}</Text>}
   <Pressable accessibilityRole="button" accessibilityLabel={tr("查看详情 ","View details ")+props.path} accessibilityState={{expanded}} onPress={()=>expand(!expanded)} style={{flexDirection:"row",alignItems:"center",gap:4,paddingVertical:10,paddingHorizontal:4}}><Text style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{tr("详情","Details")}</Text><Icon name={expanded?"ChevronUp":"ChevronDown"} size={15} color={c.foregroundMuted}/></Pressable>
  </View>
  {expanded&&<View style={{padding:12,gap:12,backgroundColor:v.canvas,borderRadius:8}}>
  {props.lineage?<VersionInfo {...props}/>:<Pressable accessibilityRole="button" onPress={()=>open(props.source)}><Text numberOfLines={2} style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{tr("修订自","Based on")}{props.source} →</Text></Pressable>}
   <Pressable accessibilityRole="button" disabled={busy||!w} onPress={async()=>{if(!w||busy)return;setBusy(true);try{await api.workspaces.ref(w.ref).setMetadata({[props.field]:null});}catch{setError(tr("移出失败","Removal failed"));}finally{setBusy(false);}}}><Text style={{fontSize:uiSize(props.theme,12),color:c.foregroundMuted}}>{tr("移出成果（保留原文件）","Untrack and keep file")}</Text></Pressable>
  </View>}
  {!!error&&<Text style={{fontSize:uiSize(props.theme,12),color:"#a35c35"}}>{error}</Text>}
 </View>;
}


type RecentEntry={workspace:string;name:string;path:string;at:number;field:string;old:boolean};
function ObserveRecent({id,report}:{id:string;report:(id:string,rows:RecentEntry[])=>void}){
 const w=useWorkspace(id);
 const metadata=w?.metadata;
 const name=workspaceLabel(w)||tr("工作区","Workspace");
 React.useEffect(()=>{
   if(!metadata){report(id,[]);return;}
   const old=new Set(revisionChains(metadata).flatMap(chain=>chain.slice(0,-1).map(r=>r.field)));
   report(id,[...records(metadata),...manualRecords(metadata),...deliveries(metadata).map(r=>({...r,field:deliveryKey(r.path)}))].map(r=>({workspace:id,name,path:r.path,at:r.at,field:r.field,old:old.has(r.field)})));
 },[metadata,name,id,report]);
 return null;
}
export function RecentOutputs(props:Base & {home?:boolean;folder?:string;term:string;more:()=>void}){
 const spaces=useWorkspaces({hosts:[props.host.id],where:w=>(!props.folder||props.folder===w.id)&&!w.background&&!w.archivingAt});
 const c=props.theme.colors;
 const [groups,update]=useState<Record<string,RecentEntry[]>>({});
 const report=React.useCallback((id:string,rows:RecentEntry[])=>update(prev=>JSON.stringify(prev[id])===JSON.stringify(rows)?prev:{...prev,[id]:rows}),[]);
 const items=spaces.flatMap(w=>groups[w.id]??[]).filter(r=>props.term?(r.name+" "+r.path).toLowerCase().includes(props.term):!r.old).sort((a,b)=>b.at-a.at);
 const seen=new Set<string>();
 const rows=items.filter(r=>{const k=JSON.stringify([r.workspace,r.path]);if(seen.has(k))return false;seen.add(k);return true}).slice(0,6);
 return <View style={{borderTopWidth:props.home?0:1,borderColor:palette(c).line}}>
  {spaces.map(w=><ObserveRecent key={w.key} id={w.id} report={report}/>)}
  {rows.map(r=><RecentFile scoped={!!props.folder} key={JSON.stringify([r.workspace,r.field])} {...props} {...r}/>)}
  {!rows.length&&<Text style={{paddingVertical:20,fontSize:uiSize(props.theme,13),color:c.foregroundMuted}}>{props.term?tr("没有匹配的文件","No matching files"):tr("暂无已收录的文件","No tracked files yet")}</Text>}
  {!props.home&&<Pressable accessibilityRole="button" onPress={props.more} style={{paddingVertical:13,flexDirection:"row",gap:6,alignItems:"center",alignSelf:"flex-start"}}><Text style={{color:palette(c).ink,fontSize:uiSize(props.theme,13)}}>{tr("查看全部文件","View all files")}</Text><Icon name="ArrowRight" size={14} color={palette(c).ink}/></Pressable>}
 </View>
}
function RecentFile(p:Base & {scoped:boolean;workspace:string;path:string;at:number;name:string}){
 const layout=useWorkspaceLayout(p.workspace),c=p.theme.colors,v=palette(c);
 const [failed,fail]=useState(false);
 const list=useRpc(catalogRpc);
 const slash=p.path.lastIndexOf("/");
 return <Pressable accessibilityRole="button" accessibilityLabel={tr("打开最近文件 ","Open recent file ")+p.path} onPress={async()=>{
  try{layout.open(documentTarget(locate(await list({workspace:p.workspace}),p.path)),{placement:{type:"focused"}});p.navigation?.openWorkspace({workspaceId:p.workspace,serverId:p.host.id});}catch{fail(true)}
 }} style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:12,minHeight:52,paddingVertical:10,paddingHorizontal:6,borderBottomWidth:1,borderColor:v.line,backgroundColor:pressed?v.tint:c.surface0})}>
  <FileMark compact path={p.path} theme={p.theme}/>
  <View style={{flex:1,minWidth:0,gap:4}}><Text numberOfLines={2} style={{color:c.foreground,fontSize:uiSize(p.theme,14),fontWeight:"500"}}>{p.path.slice(slash+1)}</Text>{(failed||!p.scoped||slash>=0)&&<Text numberOfLines={1} style={{color:c.foregroundMuted,fontSize:uiSize(p.theme,12)}}>{failed?tr("无法打开文件","Cannot open file"):[!p.scoped&&p.name,slash>=0&&p.path.slice(0,slash)].filter(Boolean).join(" / ")}</Text>}</View>
  <Text style={{color:c.foregroundMuted,fontSize:uiSize(p.theme,12)}}>{written(p.at)}</Text><Icon name="ArrowUpRight" size={15} color={c.foregroundMuted}/>
 </Pressable>
}
