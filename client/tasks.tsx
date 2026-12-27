import {tr} from "./lang";
import {Planner} from "./planner";
import {uiSize,leading} from "./visual";
import {ContinueScene} from "./scene";
import {Inbox} from "./inbox";
import {Catalog} from "./catalog";
import {returning,forget} from "./browse-state";
import { palette } from "./visual";
import { LaunchTask } from "./launch-task";

import { Landscape } from "./landscape";
import { Search } from "./search";
import { Capabilities } from "./capabilities";
import { Results, RecentOutputs } from "./results";
import { Activity } from "./activity";
import React, { useSyncExternalStore, useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import {
  useComposers,
  useAgent,
  useWorkspace,
  useWorkspaces,
  type PluginScreenProps,
  type PluginComposerPillItemProps,
} from "@getpaseo/plugin/client";
type Task = { target?: string; name: string; text: string };
const queue = new Map<string, Task>(),
  listeners = new Set<() => void>();
function scope(host: string, workspaceId: string) {
  return JSON.stringify([host, workspaceId]);
}
export function stage(hostId: string, workspaceId: string, task?: Task) {
  if (!hostId || !workspaceId) return;
  const host = scope(hostId, workspaceId);
  if (task) queue.set(host, task);
  else queue.delete(host);
  listeners.forEach((fn) => fn());
}
export function stageIfEmpty(hostId:string,workspaceId:string,task:Task){
 if(!hostId||!workspaceId||queue.has(scope(hostId,workspaceId)))return false;
 stage(hostId,workspaceId,task);return true;
}
function usePending(host: string) {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => queue.get(host),
  );
}
export function Insert({
  host,
  theme,
  workspaceId,
  agentId,
}: PluginComposerPillItemProps) {
  const agent = useAgent(agentId),
    [composer] = useComposers({ agentId }),
    task = usePending(scope(host.id, workspaceId)),
    c = theme.colors;
  if (
    !task ||
    !composer ||
    (task.target && task.target !== agentId) ||
    agent?.hostId !== host.id ||
    agent.workspaceId !== workspaceId
  )
    return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (queue.get(scope(host.id, workspaceId)) !== task) return;
          composer.setPrompt(
            composer.prompt + (composer.prompt ? "\n\n" : "") + task.text,
          );
          stage(host.id, workspaceId);
          void composer.focus().catch(() => {});
        }}
        style={{ padding: 8, borderRadius: 7, backgroundColor: c.surface2 }}
      >
        <Text style={{ color: c.foreground, fontSize:uiSize(theme,13) }}>
          {task.target ? tr("插入任务","Insert task") : tr("插入引用","Insert quote")}
        </Text>
      </Pressable>
      {task.target&&<Text numberOfLines={1} style={{color:c.foregroundMuted,fontSize:uiSize(theme,12),flexShrink:1}}>{task.name}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr("取消引用","Cancel quote")}
        onPress={() => {
          if (queue.get(scope(host.id, workspaceId)) === task)
            stage(host.id, workspaceId);
        }}
      >
        <Text style={{ color: c.foregroundMuted, padding: 6 }}>×</Text>
      </Pressable>
    </View>
  );
}
import { useWorkspaceLayout } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { TextInput } from "react-native";
type Props = PluginScreenProps;
type Colors = Props["theme"]["colors"];
type Item = {
  id: string;
  title: string;
  workspace: string;
  project: string;
  path: string;
  modified: boolean;
  kind: number;
  open: () => void;
};
function Observe({
  id,
  report,
  nav,
}: {
  id: string;
  report: (id: string, items: Item[]) => void;
  nav: Props["navigation"];
}) {
  const w = useWorkspace(id),
    layout = useWorkspaceLayout(id);
  const tabs = useWorkspaceLayout(id, (s) => s.tabs);
  const title = w?.title || w?.name,
    project = w?.projectDisplayName || "";
  const signature = JSON.stringify(
    tabs
      .filter((t) => t.paneId && t.title && (t.params.path || t.params.agentId))
      .map((t) => [t.id, t.title, t.params.path || "", t.modified]),
  );
  React.useEffect(() => {
    if (!title) return;
    const open = () => nav?.openWorkspace({ workspaceId: id });
    const common = { workspace: title, project };
    const entries: Item[] = JSON.parse(signature).map(
      ([tabId, name, path, modified]: [string, string, string, boolean]) => ({
        ...common,
        id: id + ":" + tabId,
        title: name,
        path,
        modified,
        kind: path ? 1 : 2,
        open: () => {
          if (layout.get().tabs.some((t) => t.id === tabId))
            layout.focus(tabId);
          open();
        },
      }),
    );
    report(id, [
      ...entries,
      { ...common, id, title, kind: 3, path: "", modified: false, open },
    ]);
    return () => report(id, []);
  }, [signature, title, project, id, report, layout, nav]);
  return null;
}
function startPage(section:unknown,page?:number){
  return section==="pending"?10:section==="files"?page??9:section==="folders"?3:section==="settings"?6:4;
}
export function Home({ theme, host, navigation, params, sidebar }: Props & {sidebar?:boolean}) {
  const c = theme.colors, v = palette(c);
  const [resume]=useState(()=>params.section==="files"?returning(host.id):undefined);
  const [q, set] = useState(resume?.page===5?resume.query:""),
    [width, size] = useState(800),
    [filter, pick] = useState<number>(startPage(params.section,resume?.page));
  const lastSection=React.useRef({section:params.section,host:host.id,folder:params.folder});
  React.useEffect(()=>{
    if(lastSection.current.section===params.section&&lastSection.current.host===host.id&&lastSection.current.folder===params.folder)return;
    lastSection.current={section:params.section,host:host.id,folder:params.folder};
    const r=params.section==="files"?returning(host.id):undefined;
    pick(startPage(params.section,r?.page));set(r?.page===5?r.query:"");
  },[params.section,host.id,params.folder]);
  const [groups, update] = useState<Record<string, Item[]>>({});
  const report = React.useCallback(
    (id: string, items: Item[]) => update((prev) => ({ ...prev, [id]: items })),
    [],
  );
  const available = useWorkspaces({
    hosts: [host.id],
    where: (w) => !w.background && !w.archivingAt,
    orderBy: ["lastPromptAt", "desc"],
  });
  const scoped=sidebar&&filter!==3&&filter!==0&&filter!==6?(params.folder||(available.length===1?available[0].id:undefined)):undefined;
  const spaces=scoped?available.filter(w=>w.id===scoped):available;
  const folder=useWorkspace(spaces.length===1?spaces[0]:"");
  const small = width < Math.max(640,550*(theme.fontSize?.base??14)/14);
  const writing=sidebar&&filter===4;
  const [showRecent,setShowRecent]=useState(false);
  const [detail,setDetail]=useState(false);
  const inFiles=!!scoped&&[9,5,7,1].includes(filter);
  const sections = [
    { title: tr("首页","Home"), icon: "House" as const, pages: [4, 10, 8, 2], labels: [tr("最近对话","Recent chats"), tr("待处理","Inbox"), tr("最近文件","Recent files"), tr("已打开对话","Open chats")] },
    {
      title: tr("文件","Files"), icon: "Files" as const,
      pages: [9, 5, 7, 1],
      labels: [tr("资料库","Library"),tr("任务成果","Deliverables"), tr("全文查找","Search"), tr("已打开","Open")],
    },
    { title: tr("文件夹","Folders"), icon: "Folder" as const, pages: [3, 0], labels: [tr("工作文件夹","Workspaces"), tr("打开的标签","Open tabs")] },
    { title: tr("设置","Settings"), icon: "Settings" as const, pages: [6], labels: [tr("能力","Capabilities")] },
  ];
  const current = sections.find((s) => s.pages.includes(filter))!;
  const change = (i: number) => {
    forget(host.id);
    pick(i);
    set("");
  };
  const term = q.trim().toLocaleLowerCase();
  const all = spaces.flatMap((s) => groups[s.id] || []);
  const rows = all.filter(
    (x) =>
      (filter ? x.kind === filter : x.kind !== 3) &&
      [x.title, x.project, x.workspace, x.path].some((v) =>
        v.toLocaleLowerCase().includes(term),
      ),
  );
  const fallback = !filter && !rows.length;
  const list = fallback
    ? all.filter(
        (x) =>
          x.kind === 3 &&
          (x.title + x.project).toLocaleLowerCase().includes(term),
      )
    : rows;
  const muted = { color: c.foregroundMuted, fontSize:uiSize(theme,13) };
  return (
    <View testID={writing ? "folio-writing-root" : undefined} style={{ flex: 1, backgroundColor: v.canvas }} onLayout={(e) => size(e.nativeEvent.layout.width)}>
      {(!sidebar||(small&&!writing))&&<View style={{
        backgroundColor: c.surface0, borderBottomWidth: 1, borderColor: v.line,
        paddingHorizontal: small ? 10 : 24, paddingVertical: 9,
        flexDirection: small ? "column" : "row", alignItems: small ? "stretch" : "center",
        gap: small ? 10 : 28,
      }}>
        <View style={{ flexDirection: "row", gap: 5, justifyContent:"center", flex: small ? undefined : 1 }}>
          {sections.map(({ title, icon, pages }) => {
            const active = pages.includes(filter);
            return <Pressable key={title} accessibilityRole="button"
              accessibilityState={{ selected: active }} onPress={() => change(pages[0])}
              style={({pressed}) => ({
                flex: small ? 1 : undefined, flexDirection: "row", gap: 7, alignItems: "center",
                justifyContent: "center", paddingVertical: 7, paddingHorizontal: small ? 5 : 11,
                borderRadius: 7, backgroundColor: active ? v.soft : pressed ? c.surface1 : "transparent",
              })}>
              <Icon name={icon} size={16} color={active ? v.emphasis : c.foregroundMuted} />
              <Text style={{ fontSize:uiSize(theme,14), fontWeight: active ? "600" : "500", color: active ? v.emphasis : c.foregroundMuted }}>{title}</Text>
            </Pressable>;
          })}
        </View>
      </View>}
      <ScrollView style={{flex:1}} contentContainerStyle={{
        alignItems: "center", flexGrow:1, justifyContent:"flex-start", paddingHorizontal: small ? 14 : 30, paddingTop: small ? (writing?38:18) : writing ? 38 : filter===10 ? 34 : 48, paddingBottom: 44,
      }}>
      {spaces.map((s) => (
        <Observe key={s.key} id={s.id} nav={navigation} report={report} />
      ))}
      <View style={{width:"100%", maxWidth:writing?792:current.pages.includes(4)?820:880, paddingBottom:writing&&!small?80:0}}>
        {scoped&&!writing&&!inFiles&&<View style={{flexDirection:"row",alignItems:"center",gap:8,marginBottom:15}}>
          <Icon name="FolderOpen" size={17} color={v.emphasis}/>
          <Text style={{flexShrink:1,fontSize:uiSize(theme,14),color:v.emphasis,fontWeight:"500"}} numberOfLines={1} ellipsizeMode="middle">{folder?.title||folder?.name||tr("文件夹不可用","Folder unavailable")}</Text>
          <Icon name="ChevronRight" size={13} color={c.foregroundMuted}/>
          <Text style={{fontSize:uiSize(theme,14),color:c.foregroundMuted}}>{filter===4?tr("新对话","New chat"):current.labels[current.pages.indexOf(filter)]}</Text>
        </View>}
        {(filter===9||filter===5||filter===7||filter===1||filter===0||filter===3)&&<Text accessibilityRole="header" numberOfLines={2} ellipsizeMode="middle" style={{fontWeight:"600",fontSize:uiSize(theme,small?23:27),color:c.foreground,marginBottom:filter===5||filter===9?8:22}}>{current.title===tr("文件","Files")?(inFiles?(folder?.title||folder?.name||tr("文件夹资料","Workspace files")):tr("我的文件","My files")):current.title}</Text>}
        {filter===10&&<View style={{gap:8,marginBottom:18,padding:22,borderRadius:16,backgroundColor:v.soft}}>
          <View style={{flexDirection:"row",gap:12,alignItems:"center"}}><Icon name="Clock3" size={22} color={v.emphasis}/>
          <Text style={{fontSize:uiSize(theme,25),fontWeight:"600",color:v.ink}}>{tr("待处理事项","Inbox")}</Text></View>
          <Text style={{fontSize:uiSize(theme,14),color:c.foregroundMuted}}>{tr("从上次停下的地方继续，或打开稍后审阅的文档。","Resume work or review saved files.")}</Text>
        </View>}
        {filter===9&&<Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,14),lineHeight:leading(theme,22),marginBottom:22}}>{tr("收藏常用资料，或选中多份文件交给助手处理。","Pin frequently used files or select multiple files for a task.")}</Text>}
        {filter===5&&<Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,14),lineHeight:leading(theme,22),marginBottom:24}}>{tr("核对文件变化、比较版本，确认后可继续修改。移出成果会保留原文件。","Compare changes, approve a version or keep editing. Untracking keeps the original file.")}</Text>}
        {(!sidebar||writing||filter===8)&&<View style={{ display: filter === 4||filter===8 ? "flex" : "none" }}>
          <View style={{display:detail&&writing?"none":"flex"}}>
          <Landscape folder={writing?(folder?.title||folder?.name):undefined} small={small} theme={theme}/>
          <LaunchTask focusId={writing?(params.focusId||"initial"):undefined} draftFolder={writing?scoped:undefined} banner compact={width < 460} key={host.id+scoped} {...{ host, theme, navigation, spaces }} />
          {writing&&<View style={{gap:12}}>
            <View style={{flexDirection:"row",flexWrap:"wrap",gap:12,marginVertical:10}}>
             {([[tr("查找文档","Find files"),7,"Search",tr("跨文件查找原文","Search file contents")],[tr("管理成果","Deliverables"),5,"Files",tr("对比版本与审阅","Compare and review")],[tr("查看待办","Inbox"),10,"Clock3",tr("继续未完成的工作","Pick up pending work")]] as const).map(([label,page,icon,hint])=><Pressable key={page} accessibilityRole="button" accessibilityLabel={label} onPress={()=>change(page)} style={({pressed})=>({flexGrow:1,flexBasis:small?"100%":196,minHeight:84,padding:16,gap:12,alignItems:"center",flexDirection:"row",borderRadius:16,backgroundColor:pressed?v.soft:c.surface0,borderColor:v.line,borderWidth:1})}>
              <View style={{backgroundColor:v.light?(page===7?"#E4F2EF":page===5?"#ECECFB":"#FFF0DD"):v.soft,width:40,height:40,borderRadius:13,alignItems:"center",justifyContent:"center"}}><Icon name={icon} size={20} color={v.light?(page===7?v.emphasis:page===5?"#59549D":"#945819"):v.ink}/></View>
              <View style={{flex:1,gap:5}}><Text style={{fontSize:uiSize(theme,16),color:v.ink,fontWeight:"600"}}>{label}</Text>
              <Text style={{fontSize:uiSize(theme,14),color:v.muted}}>{hint}</Text></View>
             </Pressable>)}
            </View>
            <ContinueScene folder={scoped} {...{host,theme,navigation}}/>
          </View>}
          </View>
          {writing&&scoped&&<Planner folder={scoped} focus={setDetail} {...{host,theme,navigation}}/>}
        </View>}
        {writing&&!detail&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:6,marginTop:12}}>
          <Pressable accessibilityRole="button" accessibilityState={{expanded:showRecent}} onPress={()=>setShowRecent(!showRecent)}
            style={{flexDirection:"row",minHeight:36,gap:6,alignItems:"center",paddingHorizontal:6}}>
            <Icon name={showRecent?"ChevronDown":"ChevronRight"} size={14} color={c.foregroundMuted}/>
            <Text style={{fontSize:theme.fontSize?.sm??12,color:c.foregroundMuted}}>{tr("最近使用与工作区","Recents and workspaces")}</Text>
          </Pressable>
          {showRecent&&[8,2,3,0].map(id=>{
            const group=sections.find(s=>s.pages.includes(id))!;
            return <Pressable key={id} accessibilityRole="button" onPress={()=>change(id)}
              style={{minHeight:44,justifyContent:"center",paddingHorizontal:14,borderRadius:12,backgroundColor:c.surface0,borderWidth:1,borderColor:v.line}}>
              <Text style={{fontSize:uiSize(theme,14),color:v.emphasis}}>{group.labels[group.pages.indexOf(id)]}</Text>
            </Pressable>
          })}
        </View>}
        {!writing&&<>
        {filter===4&&<ContinueScene folder={scoped} {...{host,theme,navigation}}/>}
        <View style={{
          flexDirection:small?"column":"row", alignItems:small?"stretch":"center", gap:10,
          justifyContent:"space-between", marginBottom:14,
        }}>
          <View style={{flexDirection:"row", gap:4, alignItems:"center", flexWrap:"wrap"}}>
            {sidebar&&filter===10 ? null : current.pages.length > 1 ? current.pages.map((id,i) => (
              <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:filter===id}} onPress={()=>change(id)}
                style={{minHeight:44,justifyContent:"center",paddingVertical:10,paddingHorizontal:small?7:11,borderBottomWidth:2,borderColor:filter===id?v.emphasis:"transparent"}}>
                <Text style={{fontSize:uiSize(theme,14),fontWeight:filter===id?"600":"400",color:filter===id?v.emphasis:c.foregroundMuted}}>{current.labels[i]}</Text>
              </Pressable>
            )) : <Text style={{fontSize:uiSize(theme,22),fontWeight:"700",color:c.foreground}}>{tr("设置","Settings")}</Text>}
          </View>
          {filter!==7 && filter!==6 && <View style={{
            width:small?"100%":204,flexDirection:"row",gap:8,paddingHorizontal:11,alignItems:"center",borderRadius:12,minHeight:44,borderWidth:1,borderColor:v.line,backgroundColor:c.surface0,
          }}>
            <Icon name="Search" size={15} color={c.foregroundMuted}/>
            <TextInput value={q} onChangeText={set} accessibilityLabel={tr("搜索","Search")}
              placeholder={filter===5||filter===8||filter===9?tr("搜索文件","Search files"):filter===10?tr("搜索待处理事项","Search inbox"):filter===4?tr("搜索对话","Search chats"):tr("搜索文件夹或文件","Search folders or files")}
              placeholderTextColor={c.foregroundMuted}
              style={{minWidth:0,flex:1,fontSize:uiSize(theme,13),color:c.foreground,paddingVertical:8}}/>
            {!!q && <Pressable accessibilityRole="button" accessibilityLabel={tr("清除","Clear")} style={{minHeight:44,minWidth:44,alignItems:"center",justifyContent:"center"}} onPress={()=>set("")}><Icon name="X" size={15} color={c.foregroundMuted}/></Pressable>}
          </View>}
        </View>
        {filter===10?<Inbox key={host.id+scoped} folder={scoped} {...{theme,host,navigation,term}}/>:filter===9?<Catalog scoped={!!scoped} key={host.id+scoped} {...{theme,host,navigation,term,small}} ids={spaces.map(s=>s.id)}/>:filter === 7 ? (
          <Search
            key={host.id+scoped}
            ids={spaces.map((w) => w.id)}
            host={host}
            theme={theme}
            navigation={navigation}
          />
        ) : filter === 6 ? (
          <Capabilities
            key={host.id}
            host={host}
            theme={theme}
            navigation={navigation}
            term={term}
          />
        ) : filter === 8 ? (
          <RecentOutputs folder={scoped} theme={theme} host={host} navigation={navigation} term={term} more={()=>change(5)}/>
        ) : filter === 5 ? (
          <Results key={host.id+scoped} folder={scoped} find={()=>change(7)}
            theme={theme}
            host={host}
            navigation={navigation}
            term={term}
          />
        ) : filter === 4 ? (
          <Activity folder={scoped}
            theme={theme}
            host={host}
            navigation={navigation}
            term={term}
          />
        ) : (
          <>
            {!!list.length && (
              <View
                style={{
                  flexDirection: "row",
                  marginTop: 6,
                  marginBottom: 8,
                  paddingHorizontal: 8,
                }}
              >
                <Text style={{ ...muted, flex: 1 }}>
                  {filter === 3 || fallback ? tr("文件夹","Folders") : tr("已打开的标签","Open tabs")}
                </Text>
                {!small && (
                  <Text style={{ ...muted, width: "30%" }}>
                    {filter === 3 || fallback ? tr("项目","Projects") : tr("文件夹","Folders")}
                  </Text>
                )}
                <View style={{ width: 24 }} />
              </View>
            )}
            {!!list.length && <View style={{borderWidth:1,borderColor:v.line,borderRadius:10,backgroundColor:c.surface0,overflow:"hidden"}}>{list.map((t) => (
              <ItemRow theme={theme} key={t.id} item={t} c={c} small={small} />
            ))}</View>}
            {!list.length && (
              <View
                style={{ alignItems: "center", paddingVertical: 58, gap: 15 }}
              >
                <Icon
                  name={term ? "Search" : "Layers"}
                  size={26}
                  color={c.foregroundMuted}
                />
                <Text style={{ color: c.foreground, fontSize:uiSize(theme,16) }}>
                  {term
                    ? tr("没有匹配结果","No matches")
                    : filter === 1
                      ? tr("没有打开的文件","No open files")
                      : filter === 2
                        ? tr("没有打开的对话","No open chats")
                        : tr("尚无文件夹","No folders yet")}
                </Text>
                {term ? (
                  <Pressable accessibilityRole="button" onPress={() => set("")}>
                    <Text style={muted}>{tr("清除搜索条件","Clear search")}</Text>
                  </Pressable>
                ) : (
                  <Text style={muted}>
                    {spaces.length
                      ? tr("打开文件夹后，使用 Paseo 的文件列表或对话标签。","Use Paseo files or chat tabs after opening a folder.")
                      : tr("使用 Paseo 的「＋」新建文件夹。","Use + in Paseo to create a folder.")}
                  </Text>
                )}
              </View>
            )}
          </>
        )}
        </>}
      </View>
      </ScrollView>
    </View>
  );
}
function ItemRow({
  theme, item: t,
  c,
  small,
}: {
  theme:Props["theme"]; item: Item;
  c: Colors;
  small: boolean;
}) {
  const ext = t.path.split(".").pop()?.toLowerCase() || "";
  const [icon, tint] =
    t.kind === 3
      ? ["Folder", "#a57336"]
      : t.kind === 2
        ? ["MessageSquare", "#8560b2"]
        : ["csv", "xlsx", "ods"].includes(ext)
          ? ["Table2", "#17835b"]
          : ["pdf", "pptx"].includes(ext)
            ? ["FileText", "#bc563b"]
            : ["jpg", "png", "jpeg"].includes(ext)
              ? ["Image", "#8061b9"]
              : ["FileText", "#4578be"];
  const sub = t.kind === 3 ? t.project : t.workspace;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={t.open}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        borderBottomWidth: 1,
        borderColor: c.border,
        paddingHorizontal: 8,
        paddingVertical: 14,
        backgroundColor: pressed ? c.surface2 : "transparent",
      })}
    >
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 13,
          paddingRight: 10,
        }}
      >
        <View
          style={{
            width: 38,
            height: 40,
            borderRadius: 9,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: tint + "15",
          }}
        >
          <Icon name={icon} color={tint} size={20} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            numberOfLines={1}
            style={{ fontSize:uiSize(theme,15), fontWeight: "500", color: c.foreground }}
          >
            {t.title}
            {t.modified ? tr(" · 未保存"," · Unsaved") : ""}
          </Text>
          {small && !!sub && (
            <Text
              numberOfLines={1}
              style={{ color: c.foregroundMuted, fontSize:uiSize(theme,12) }}
            >
              {sub}
            </Text>
          )}
        </View>
      </View>
      {!small && (
        <Text
          numberOfLines={1}
          style={{ width: "30%", fontSize:uiSize(theme,13), color: c.foregroundMuted }}
        >
          {sub}
        </Text>
      )}
      <Icon name="ChevronRight" size={16} color={c.foregroundMuted} />
    </Pressable>
  );
}

