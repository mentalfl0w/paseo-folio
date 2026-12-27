import {workspaceLabel} from "./folder-order";
import {place} from "./lang";
import {tr} from "./lang";
import {documentTarget} from "./reader-target";
import {uiSize,leading} from "./visual";
import {returning,remember,forget,markdown,location} from "./browse-state";
import { palette } from "./visual";
import { ComposeTask } from "./compose-task";
import React, { useState, useRef } from "react";
import { View, Text, Pressable, TextInput, ScrollView } from "react-native";
import {
  useWorkspace,
  useWorkspaceLayout,
  useRpc,
  usePaseo,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
import {reveal} from "./passage";
import { searchRpc, type Hit, type Result } from "../shared/search";
import { stage } from "./tasks";
type Props = Pick<PluginScreenProps, "host" | "theme" | "navigation"> & {
  ids: string[];
};
function Choice({
  id,
  current,
  onPress,
  theme,
}: {
  id: string;
  current: boolean;
  onPress: () => void;
  theme: Props["theme"];
}) {
  const w = useWorkspace(id),
    c = theme.colors,v=palette(c);
  if (!w) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: current }}
      onPress={onPress}
      style={{
        padding: 10,
        borderRadius: 8,
        backgroundColor: current ? v.soft : "transparent",
      }}
    >
      <Text
        style={{ color: current?v.emphasis:c.foreground, fontWeight: current ? "600" : "400" }}
      >
        {workspaceLabel(w) || id}
      </Text>
    </Pressable>
  );
}
export function Search(props: Props) {
  const [selected, choose] = useState(()=>returning(props.host.id)?.workspace??"");
  const id = props.ids.includes(selected) ? selected : props.ids[0];
  if (!id)
    return (
      <Text
        style={{
          color: props.theme.colors.foregroundMuted,
          paddingVertical: 26,
        }}
      >
        {tr("请先用「＋」打开一个工作文件夹。","Open a folder with + first.")}</Text>
    );
  return (
    <View style={{ gap: 12, padding:18, borderRadius:14,borderWidth:1,borderColor:palette(props.theme.colors).line,backgroundColor:props.theme.colors.surface0 }}>
      {props.ids.length>1&&<ScrollView
        horizontal
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 6 }}
      >
        {props.ids.map((i) => (
          <Choice
            key={i}
            id={i}
            theme={props.theme}
            current={id === i}
            onPress={() => {forget(props.host.id);choose(i)}}
          />
        ))}
      </ScrollView>}
      <Find key={id} {...props} id={id} />
    </View>
  );
}
function Find({ host, theme, navigation, id }: Props & { id: string }) {
  const w = useWorkspace(id),
    api = usePaseo(),
    layout = useWorkspaceLayout(id),
    run = useRpc(searchRpc);
  const c = theme.colors,
    serial = useRef(0);
  const [resume]=useState(()=>returning(host.id));
  const restore=resume?.page===7&&resume.workspace===id&&resume.directory===w?.directory?resume:undefined;
  const [positions,move]=useState<Record<string,number>>(restore?.positions??{});
  function current(hit:Hit,index:number):Hit{
    const {segments,...first}=hit;
    return index>0&&segments?.[index-1]?{path:hit.path,...segments[index-1]}:first;
  }
  const [query, type] = useState(restore?.query??""),
    [result, set] = useState<Result>(),
    [selected, pick] = useState<Hit[]>([]),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [compose, toggle] = useState(false),
    [saving, save] = useState(false);
  React.useEffect(()=>{
    if(!restore||!w||w.hostId!==host.id)return;
    forget(host.id);
    type(restore.query);
    const n=++serial.current;
    wait(true);
    run({workspace:id,query:restore.query}).then(data=>{
      if(n!==serial.current)return;
      set(data);
      pick(data.hits.filter(x=>restore.paths.includes(x.path)).map(x=>current(x,positions[x.path])));
    }).catch(()=>{if(n===serial.current)say(tr("无法刷新搜索结果，请重新搜索。","Search again to refresh results."))})
      .finally(()=>{if(n===serial.current)wait(false)});
    return ()=>{++serial.current};
  },[restore,w?.hostId,host.id,id]);
  if (!w || w.hostId !== host.id) return null;
  const references =
    tr("参考资料（以下内容为文档摘录）：\n","References (document excerpts):\n") +
    selected
      .map(
        (r) => JSON.stringify(r.path) + " · " + place(r.location) + "\n" + r.excerpt,
      )
      .join("\n\n");
  const enabled = w.metadata["folio.search"] === true;
  const muted = { color: c.foregroundMuted, fontSize:uiSize(theme,13), lineHeight:leading(theme,20) };
  const row = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 10,
  };
  function button(
    title: string,
    fn: () => void,
    disabled = false,
    primary = false,
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={fn}
        style={{
          minHeight:44,justifyContent:"center",paddingVertical: 10,
          paddingHorizontal: 14,
          borderRadius: 8,
          backgroundColor: primary ? palette(c).accent : c.surface2,
          opacity: disabled ? 0.55 : 1,
        }}
      >
        <Text style={{ fontSize:uiSize(theme,14), color: primary ? "white" : c.foreground }}>
          {title}
        </Text>
      </Pressable>
    );
  }
  async function submit() {
    const term = query.trim();
    if (!term || busy) return;
    const n = ++serial.current;
    wait(true);
    say("");
    move({});pick([]);toggle(false);
    set(undefined);
    try {
      const data = await run({ workspace: id, query: term });
      if (n === serial.current) set(data);
    } catch {
      if (n === serial.current) say(tr("搜索未完成，请检查主机连接或稍后重试。","Search incomplete. Check connection or retry later."));
    } finally {
      if (n === serial.current) wait(false);
    }
  }
  return (
    <View style={{ gap: 15 }}>
      <View style={row}>
        <TextInput
          accessibilityLabel={tr("检索文件名或正文","Search file names or contents")}
          value={query}
          maxLength={100}
          placeholder={tr("输入文件名或正文关键词","Search names or content")}
          placeholderTextColor={c.foregroundMuted}
          onChangeText={(v) => {
            ++serial.current;
            wait(false);
            type(v);
            set(undefined);
            say("");
          }}
          onSubmitEditing={() => void submit()}
          style={{
            flex: 1,
            minWidth: 0,
            fontSize:uiSize(theme,15),
            padding: 11,
            borderRadius: 9,
            borderWidth: 1,
            borderColor: c.border,
            color: c.foreground,
          }}
        />
        {button(
          busy ? tr("搜索中","Searching") : tr("搜索","Search"),
          () => void submit(),
          busy || !query.trim(),
          true,
        )}
      </View>
      {!result && (
        <Text style={muted}>
          {tr("可搜索 Word、Excel、PPT、含文字的 PDF 和文本文件。每次最多检查 150 份文件，每份最多展示 12 处。","Search Word, Excel, slides, text PDFs and plain text. Up to 150 files and 12 matches per file.")}</Text>
      )}
      {!!selected.length && (
        <View style={{ gap: 7 }}>
          <View style={{ ...row, flexWrap: "wrap" }}>
            {button(
              tr("引用所选（","Quote selected (") + selected.length + tr("）",")"),
              () => {
                stage(host.id, id, {
                  name: tr("检索引用","Search references"),
                  text: references,
                });
                say(
                  tr("引用已准备好。打开此工作区的对话，点击「插入引用」后再发送。","Ready. Open a workspace chat and insert the quote before sending."),
                );
              },
              false,
              true,
            )}
            {button(compose ? tr("收起任务","Hide task") : tr("创建任务","Create task"), () => toggle(!compose))}
            {button(tr("清空","Clear"), () => {
              pick([]);
              toggle(false);
              say("");
            })}
          </View>
          <Text style={muted}>{selected.map((x) => x.path).join("、")}</Text>
          {compose && (
            <ComposeTask {...{ id, theme, host, navigation, references }} />
          )}
        </View>
      )}
      {!!message && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ ...muted, color: c.foreground }}
        >
          {message}
        </Text>
      )}
      {result && (
        <Text style={muted}>
          {tr("找到","Found")}{result.hits.length} {tr("份 · 已检查","files · Checked")}{result.checked} {tr("份","files")}{result.skipped ? " · " + result.skipped + tr(" 份解析不完整"," incomplete files") : ""}
          {result.partial ? tr(" · 已达扫描上限"," · Scan limit reached") : ""}
        </Text>
      )}
      {result?.hits.map((hit) => {
        const count=1+(hit.segments?.length??0);
        const index=positions[hit.path]>0&&positions[hit.path]<count?positions[hit.path]:0;
        const r=current(hit,index);
        function go(i:number){
          move({...positions,[hit.path]:i});
          pick(list=>list.map(x=>x.path===hit.path?current(hit,i):x));
        }
        const checked = selected.some((x) => x.path === r.path);
        const open=(source=false)=>{
          try {
            remember({page:7,host:host.id,workspace:id,directory:w.directory,query,positions,paths:selected.map(x=>x.path)});
            const tab=layout.open({...documentTarget(r.path),params:location(r.path,r.location,source)},{placement:{type:"focused"}});
            if(r.signature&&/\.docx$/i.test(r.path))reveal(JSON.stringify([host.id,id,tab.tabId]),{path:r.path,index:-1,signature:r.signature,label:"",paragraph:""});
            navigation?.openWorkspace({workspaceId:id,serverId:host.id});
          } catch {forget(host.id);say(tr("文件无法打开，请重新搜索。","Search again to open this file."))}
        };
        return (
          <View key={r.path}>
          <View
            style={{
              ...row,
              borderTopWidth: 1,
              borderColor: c.border,
              paddingTop: 12, paddingBottom:5,
            }}
          >
            <Pressable
              accessibilityRole="checkbox" aria-checked={checked}
              accessibilityState={{ checked }}
              accessibilityLabel={r.path}
              onPress={() => {
                say("");
                if (!checked && selected.length >= 8) {
                  say(tr("一次最多引用 8 份文件。","Quote up to 8 files."));
                  return;
                }
                pick(
                  checked
                    ? selected.filter((x) => x.path !== r.path)
                    : [...selected, r],
                );
              }}
              style={{ ...row, flex: 1 }}
            >
              <View
                style={{
                  width: 21,
                  height: 21,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: checked ? palette(c).accent : c.border,
                  backgroundColor: checked ? palette(c).accent : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: "white" }}>{checked ? "✓" : ""}</Text>
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <Text
                  style={{
                    fontSize:uiSize(theme,15),
                    fontWeight: "600",
                    color: c.foreground,
                  }}
                >
                  {r.path}
                </Text>
                <Text style={muted}>
                  {place(r.location)}　{r.excerpt}
                </Text>
              </View>
            </Pressable>
            <View style={{gap:6,alignItems:"center"}}>
              {button(markdown(r.path)?tr("预览","Preview"):tr("打开","Open"),()=>open(),false,true)}
              {markdown(r.path)&&/^第 (\d+) 行$/.test(r.location)&&
                <Pressable accessibilityRole="button" onPress={()=>open(true)} style={{padding:5}}>
                  <Text style={{color:palette(c).emphasis,fontSize:uiSize(theme,13)}}>{tr("定位原文","Show source")}</Text>
                </Pressable>}
            </View>
          </View>
          {count>1&&<View style={{...row,flexWrap:"wrap",paddingVertical:6}}>
            {button(tr("上一处","Previous"),()=>go(index-1),index===0)}
            <Text accessibilityLiveRegion="polite" style={muted}>{index+1} / {count}{checked?tr(" · 已选当前片段"," · Selected"):""}</Text>
            {button(tr("下一处","Next"),()=>go(index+1),index+1===count)}
          </View>}
          </View>
        );
      })}
      <View
        style={{
          ...row,
          flexWrap: "wrap",
          borderTopWidth: 1,
          borderColor: c.border,
          paddingTop: 16,
        }}
      >
        <Text style={{ ...muted, flex: 1 }}>
          {tr("允许新对话搜索此文件夹的正文。开启后，文件摘录可能发送给模型。","Allow new chats to search this folder. Excerpts may be sent to the model.")}</Text>
        {button(
          enabled ? tr("关闭助手检索","Disable agent search") : tr("允许助手检索","Allow agent search"),
          async () => {
            save(true);
            try {
              await api.workspaces
                .ref(w!.ref)
                .setMetadata({ "folio.search": !enabled });
              say(
                enabled
                  ? tr("已关闭助手检索。","Agent search disabled.")
                  : tr("支持文件检索的助手可在新对话中搜索正文。","Compatible agents can search contents in new chats."),
              );
            } catch {
              say(tr("未能更新设置。","Could not update settings."));
            } finally {
              save(false);
            }
          },
          saving,
        )}
      </View>
    </View>
  );
}
