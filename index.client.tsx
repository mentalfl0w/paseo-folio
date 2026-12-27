import {tr} from "./client/lang";
import {english,bindLanguage} from "./client/lang";
import {localizedTemplates,templateText} from "./client/commands";
import {z as readerSchema} from "zod";
import {ReaderPanel} from "./client/reader-panel";
import {AnswerActions} from "./client/answer-actions";
import {excerptRpc,sourceId} from "./shared/excerpt";
import {Commands,Conversations} from "./client/folder-nav";
import {panels} from "./shared/preview";
import {Compatibility} from "./client/compat";
import {CompactFooter,OfficeInput} from "./client/office-controls";
import {addToolActivity} from "./client/tool-activity";
import {useSimple,changeDisplay,bindOffice} from "./client/display";
import {addTaskBubble} from "./client/task-bubble";
import { palette } from "./client/visual";
import { folioIcon } from "./client/brand";
import { Welcome } from "./client/setup";
import { first } from "./client/readiness";
import { Protection } from "./client/protection-panel";
import { OfficePanel } from "./client/office";
import { FolderChoice } from "./client/start";
import { ReplyReview } from "./client/reply-review";
import { Home, Insert } from "./client/tasks";

import { DocumentPanel } from "./client/document";

import React, { useState, useSyncExternalStore } from "react";
import {
  Pressable,
  Text,
  ScrollView,
  View,
  Alert,
  TextInput,
} from "react-native";
import {
  usePaseo,
  useWorkspace,
  useAgent,
  useAgents,
  useWorkspaces,
  type PluginClientContext,
  type PluginSidebarViewProps as Props,
} from "@getpaseo/plugin/client";
import { Icon, SidebarRow } from "@getpaseo/plugin/client/ui";

type Ref<K extends "agent" | "workspace"> = NonNullable<Props["active"][K]>;
function Conversation({ entity, view }: { entity: Ref<"agent">; view: Props }) {
  const data = useAgent(entity);
  return data ? (
    <Row
      view={view}
      selected={view.active.agent?.key === entity.key}
      title={data.title || tr("新对话","New chat")}
      state={data.attentionReason==="permission"?tr("待确认","Needs approval"):data.status==="error"?tr("未完成","Incomplete"):data.status==="running"||data.status==="initializing"?tr("进行中","In progress"):""}
      onPress={() => view.navigation.openAgent(entity)}
    />
  ) : null;
}
function readFlag(value: unknown) {
  if (value == null) return false;
  if (
    typeof value === "object" &&
    "version" in value &&
    value.version === 1 &&
    "enabled" in value &&
    typeof value.enabled === "boolean"
  )
    return value.enabled;
  return null;
}
function Folder({ entity, view }: { entity: Ref<"workspace">; view: Props }) {
  const data = useWorkspace(entity);
  const api = usePaseo();
  const [busy, setBusy] = useState(false);
  const marked = readFlag(data?.metadata["paseo-folio"]);
  async function change() {
    if (busy || marked === null || !data) return;
    setBusy(true);
    try {
      await api.workspaces.ref(entity).setMetadata({
        "paseo-folio": marked
          ? null
          : { version: 1, enabled: true, outputRelativePath: "outputs" },
      });
    } catch {
      Alert.alert(tr("未能更新文件夹标记，请检查主机连接","Could not update folder. Check your connection."));
    } finally {
      setBusy(false);
    }
  }
  const c = view.theme.colors;
  const active = view.active.workspace?.key === entity.key;
  const title = data?.title || data?.name || "";
  return !data ? null : (
    <View
      style={{
        flexDirection: "row",
        gap: 6,
        borderRadius: 8,
        backgroundColor: active ? c.surface2 : "transparent",
        alignItems: "center",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={() => view.navigation.openWorkspace(entity)}
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingVertical: 11,
          paddingLeft: 10,
        }}
      >
        <Icon
          name={active ? "FolderOpen" : "Folder"}
          size={16}
          color={active ? c.foreground : c.foregroundMuted}
        />
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            color: c.foreground,
            fontSize: 14,
            fontWeight: active ? "600" : "400",
          }}
        >
          {title}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={(marked ? tr("取消收藏","Unfavorite") : tr("收藏","Favorite")) + title}
        disabled={busy || marked === null}
        onPress={change}
        style={{ padding: 10 }}
      >
        <Icon
          name={busy ? "Loader" : marked ? "BookmarkCheck" : "Bookmark"}
          color={marked ? c.foreground : c.foregroundMuted}
          size={15}
        />
      </Pressable>
    </View>
  );
}
function Row({
  view,
  selected,
  state,
  title,
  onPress,
}: {
  view: Props;
  selected: boolean;
  state:string;
  title: string;
  onPress: () => void;
}) {
  const c = view.theme.colors, v=palette(c);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        borderRadius: 10,
        padding: 10, flexDirection:"row",alignItems:"center",gap:10,
        backgroundColor: selected ? v.soft : "transparent",
      }}
    >
      <Icon name={state===tr("进行中","In progress")?"Clock3":state?"CircleAlert":"MessageSquare"} size={15} color={state===tr("未完成","Incomplete")?c.statusDanger:selected?v.emphasis:c.foregroundMuted}/>
      <Text numberOfLines={1} style={{ color:selected?v.emphasis:c.foreground,flex:1,fontSize:14,lineHeight:21,fontWeight:selected?"500":"400" }}>
        {title}
      </Text>
      {!!state&&<Text style={{fontSize:12,color:state===tr("未完成","Incomplete")?c.statusDanger:c.foregroundMuted}}>{state}</Text>}
    </Pressable>
  );
}
function Office(view: Props) {
  const [query, search] = useState("");
  const term = query.trim().toLowerCase();
  const c = view.theme.colors, v=palette(c);
  const [all, setAll] = useState(true);
  const simple=useSimple();
  const [folders,showFolders]=useState(false),[chats,showChats]=useState(true),[more,showMore]=useState(false);
  const showGroup=folders||!simple||!!term;
  const groups = useWorkspaces({
    where: (w) =>
      !w.background &&
      !w.archivingAt &&

      (all || readFlag(w.metadata["paseo-folio"]) === true),
    groupBy: (w) => ({
      key: JSON.stringify([w.hostId, w.projectId]),
      title: w.projectDisplayName || tr("独立文件夹","Standalone folder"),
    }),
  });
  const matching=useWorkspaces({where:w=>!w.background&&!w.archivingAt&&[w.name,w.title,w.projectDisplayName].some(t=>t?.toLowerCase().includes(term))});
  const visible=new Set(matching.map(w=>w.key));
  const filtered=groups.map(g=>({...g,items:g.items.filter(i=>visible.has(i.key))})).filter(g=>g.items.length);
  const keys = new Set(groups.flatMap((g) => g.items.map((w) => w.key)));
  const recent = useAgents({
    where: (a) =>
      keys.has(a.workspace.key) && !a.background && a.status!=="closed" && (!term||visible.has(a.workspace.key)||!!a.title?.toLowerCase().includes(term)),
    orderBy: ["lastActivityAt", "desc"],
  });
  const caption = { color: c.foregroundMuted, fontSize: 13 };
  return (
    <View style={{ flex: 1, paddingHorizontal: 14, paddingTop: 12 }}>
      {(
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginHorizontal: 4,
          borderWidth:1,borderColor:c.border,
            borderRadius: 8,
            paddingHorizontal: 10,
            backgroundColor: c.surface0,
          }}
        >
          <Icon name="Search" color={c.foregroundMuted} size={15} />
          <TextInput
            value={query}
            onChangeText={search}
            placeholder={tr("搜索文件夹和对话","Search folders and chats")}
            accessibilityLabel={tr("搜索文件夹和对话","Search folders and chats")}
            placeholderTextColor={c.foregroundMuted}
            style={{
              flex: 1,
              paddingVertical: 10,
              fontSize: 13,
              color: c.foreground,
              minWidth: 0,
            }}
          />
          {!!query && (
            <Pressable
              onPress={() => search("")}
              accessibilityLabel={tr("清空搜索","Clear search")}
              accessibilityRole="button"
            >
              <Icon name="X" size={16} color={c.foregroundMuted} />
            </Pressable>
          )}
        </View>
      )}
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:7,marginTop:8,marginBottom:2}}>
        <Pressable accessibilityRole="button" accessibilityState={{expanded:showGroup}} onPress={()=>{if(!simple||term)return;showFolders(!folders)}} disabled={!simple||!!term} style={{flexDirection:"row",alignItems:"center",gap:6,paddingVertical:10}}>
          <Icon name={simple?(showGroup?"ChevronDown":"ChevronRight"):"Folder"} size={15} color={c.foregroundMuted}/><Text style={{...caption,fontWeight:"600"}}>{all?tr("工作文件夹","Workspaces"):tr("收藏的文件夹","Favorite folders")}</Text>
        </Pressable>
        {(showGroup||!all)&&<Pressable accessibilityRole="button" accessibilityLabel={all?tr("只看收藏","Favorites only"):tr("显示全部文件夹","Show all folders")} onPress={()=>setAll(!all)} style={{padding:7,flexDirection:"row",alignItems:"center",gap:4}}>
          <Icon name={all?"Bookmark":"Folder"} size={13} color={all?c.foregroundMuted:v.ink}/>
          <Text style={{...caption,color:all?c.foregroundMuted:v.ink}}>{all?tr("收藏","Favorite"):tr("全部","All")}</Text>
        </Pressable>}
        {!showGroup&&all&&<Text style={{...caption,paddingRight:8}}>{keys.size}</Text>}
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        {showGroup&&!filtered.length && (
          <Text style={{ ...caption, marginVertical: 20, lineHeight: 21 }}>
            {term
              ? tr("未找到匹配的文件夹","No matching folders")
              : all
                ? tr("使用「＋」新建文件夹。","Use + to create a folder.")
                : tr("点「＋」新建文件夹，或从「全部」打开已有文件夹。","Use + to create a folder or open one from All.")}
          </Text>
        )}

        {showGroup&&filtered.map((g) => (
          <View key={g.key} style={{ marginTop: 6, gap: 3 }}>
            {g.items.length>1 && <Text
              numberOfLines={1}
              style={{ ...caption, marginLeft: 5, marginBottom: 4 }}
            >
              {g.title}
            </Text>}
            {g.items.map((w) => (
              <Folder key={w.key} entity={w} view={view} />
            ))}
          </View>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel={tr("最近对话","Recent chats")} accessibilityState={{expanded:chats}} onPress={()=>showChats(!chats)} style={{flexDirection:"row",alignItems:"center",gap:6,paddingVertical:12,paddingHorizontal:7,marginTop:4,borderTopColor:c.border,borderTopWidth:1}}>
          <Icon name={chats?"ChevronDown":"ChevronRight"} size={14} color={c.foregroundMuted}/>
          <Text style={{...caption,fontWeight:"600"}}>{tr("最近对话","Recent chats")}</Text>
        </Pressable>
        {chats&&!recent.length&&<Text style={{...caption,padding:10}}>{term?tr("没有匹配的对话","No matching chats"):tr("开始任务后，对话会保存在这里。","Your chats will appear here.")}</Text>}
        {chats&&recent.slice(0,more?recent.length:8).map(a=><Conversation key={a.key} entity={a} view={view}/>)}
        {chats&&recent.length>8&&<Pressable accessibilityRole="button" onPress={()=>showMore(!more)} style={{padding:10}}><Text style={caption}>{more?tr("收起","Collapse"):tr("查看全部对话","View all chats")}</Text></Pressable>}
      </ScrollView>
      <View style={{flexDirection:"row",gap:3,padding:3,borderRadius:10,backgroundColor:c.surface2,margin:6}}>
        {[true,false].map(compact=><Pressable key={String(compact)} accessibilityRole="button" accessibilityState={{selected:compact===simple}} onPress={()=>changeDisplay(compact)}
          style={{flex:1,paddingVertical:8,borderRadius:8,alignItems:"center",backgroundColor:compact===simple?c.surface0:"transparent"}}>
          <Text style={{color:compact===simple?v.emphasis:c.foregroundMuted,fontSize:13,fontWeight:compact===simple?"600":"400"}}>{compact?tr("简洁","Simple"):tr("完整","Full")}</Text>
        </Pressable>)}
      </View>
    </View>
  );
}
export default function contribute(client: PluginClientContext) {
  bindLanguage(client);
  const controller = client.sidebarView;
  bindOffice(controller);
  const taskBubble=addTaskBubble(client);
  const removeTools=addToolActivity(client);
  const setup = client.addScreen({
    id: "setup",
    title: "Folio",
    Component: Welcome,
  });
  const home = client.addScreen({
    id: "home",
    title: tr("Folio  ·  工作台","Folio  ·  Workspace"),
    Component: function WorkspaceHome(props) {
      const office=useOfficeMode(),simple=useSimple();
      return <Home {...props} sidebar={office&&simple&&props.layout.platform==="web"}/>;
    },
  });
  function useOfficeMode() {
    return useSyncExternalStore(
      (fn) => controller.subscribe(fn),
      () => controller.isActive("office"),
    );
  }
  const launcher = client.addSidebarHeaderItem({
    id: "home-link",
    title: "Folio",
    Component: function OverviewLink(props) {
      const {openScreen,currentScreen}=props;
      const active = useOfficeMode(),simple=useSimple();
      if(!active)return null;
      if(!simple)return <>
        <SidebarRow id="home" icon={folioIcon} label={tr("Folio 工作台","Folio workspace")} active={currentScreen?.screenId==="home"} onPress={()=>openScreen({screenId:"home"})}/>
        {!currentScreen&&<SidebarRow id="files" icon="Files" label={tr("我的文件","My files")} onPress={()=>openScreen({screenId:"home",params:{section:"files"}})}/>}
      </>;
      return <Commands {...props}/>;
    },
  });
  const actions=client.addChatFooterItem({id:"answer-actions",Component:function Actions(props){
    const active=useOfficeMode(),simple=useSimple();
    return active&&simple?<AnswerActions key={props.agentId} {...props}/>:null;
  }});
  const replyReview = client.addChatFooterItem({
    id: "reply-document-review",
    Component: function OfficeReplyReview(props) {
      return useOfficeMode() ? <ReplyReview {...props} /> : null;
    },
  });
  const favorite = client.addNewWorkspaceItem({
    id: "folio-favorite",
    Component: function FavoriteItem(props) {
      return useOfficeMode() ? (
        <FolderChoice key={props.host.id} {...props} />
      ) : null;
    },
  });
  const excerpts=client.addAttachmentSource({id:sourceId,title:tr("引用文字","Quote"),icon:"Quote",pickerTitle:tr("引用文字","Quote"),searchPlaceholder:tr("粘贴要引用的原文","Paste text to quote"),search:excerptRpc});
  const shortcuts=localizedTemplates(english()).map(t=>client.addSlashCommand({
    context:"agent",name:t.name,description:t.title+tr("（放入草稿）"," (insert in draft)"),argumentHint:tr("补充要求","Instructions"),
    onSubmit({composers,agent,args}){
      const list=composers({agentId:agent.id});
      if(list.length!==1)throw Error(tr("请先打开目标对话。","Open the target chat first."));
      const input=list[0];
      const original="/"+t.name+(args?" "+args:"");
      const pending=input.prompt;
      try{
        const text=templateText(t,args,english());
        input.setPrompt(!pending||pending.trim()===original.trim()?text:pending+"\n\n"+text);
        void input.focus().catch(()=>{});
      }catch(e){if(!pending)input.setPrompt(original);throw e}
    }
  }));
  const inputControl=client.addComposerPillItem({
    title:tr("办公工具","Office tools"),id:"file-reference",
    Component:function QuickFile(props){
      const active=useOfficeMode(),simple=useSimple();
      return active&&simple?<OfficeInput key={JSON.stringify([props.host.id,props.workspaceId,props.agentId])} {...props}/>:null;
    },
  });
  const composerItem = client.addComposerPillItem({
    title: tr("插入引用","Insert quote"),
    id: "insert",
    Component: Insert,
  });
  const compat=client.addFilePanel({id:"compatible",title:tr("Folio 兼容预览","Folio compatibility preview"),icon:"FileText",files:{extensions:panels.compatible},minWidth:320,Component:Compatibility});
  const guard = client.addFilePanel({
    id: "protection",
    title: tr("Folio 文件保护","Folio file protection"),
    icon: "FileText",
    files: { extensions: ["md", "txt", "csv"] },
    minWidth: 320,
    Component: Protection,
  });
  const officeFiles = client.addFilePanel({
    id: "office-files",
    title: tr("Folio 预览","Folio preview"),
    icon: "FileText",
    files: { extensions: panels.office },
    minWidth: 320,
    Component: OfficePanel,
  });
  const reader=client.addWorkspacePanel({
    id:"reader",title:tr("Folio 阅读","Folio reading"),icon:"FileText",locations:["workspace"],
    params:readerSchema.object({path:readerSchema.string().min(1).max(1024)}),
    identity:({path})=>path,Component:ReaderPanel,
  });
  const panel = client.addFilePanel({
    id: "word",
    title: tr("Folio 审阅","Folio review"),
    icon: "FileText",
    files: { extensions: panels.word },
    minWidth: 510,
    Component: DocumentPanel,
  });
  function Toggle({
    host,theme,layout,
    openScreen,
  }: import("@getpaseo/plugin/client").PluginSidebarItemProps) {
    const active = useOfficeMode(),simple=useSimple();
    if(active&&simple&&layout.platform==="web")return <CompactFooter theme={theme} exit={()=>{void controller.toggle("office").catch(()=>Alert.alert(tr("无法切换模式","Could not switch modes")));}}/>;
    return (
      <SidebarRow
        icon={active ? "ArrowLeft" : folioIcon}
        label={active ? tr("返回 Paseo","Back to Paseo") : tr("办公模式","Office mode")}
        onPress={() => {
          controller
            .toggle("office")
            .then(() => {
              if (!active) openScreen({ screenId: first(host.id) ? "setup" : "home" });
            })
            .catch(() => Alert.alert(tr("无法切换模式","Could not switch modes")));
        }}
      />
    );
  }
  const remove = client.addSidebarView({
    id: "office",
    title: tr("办公","Office"),
    Component: function Side(props){return useSimple()?<Conversations {...props}/>:<Office {...props}/>},
  });
  const header = client.addSidebarFooterItem({
    id: "mode",
    title: "Paseo Folio",
    Component: Toggle,
  });
  return () => {
    setup();
    header();
    favorite();
    excerpts();
    shortcuts.forEach(stop=>stop());
    inputControl();
    composerItem();
    replyReview();
    actions();
    taskBubble();
    removeTools();
    launcher();
    home();

    guard();
    compat();
    officeFiles();
    reader();
    panel();
    remove();
  };
}
