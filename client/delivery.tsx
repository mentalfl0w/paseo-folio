import {tr} from "./lang";
import {reviewRpc,reviewLabel} from "../shared/review";
import {readablePath} from "../shared/work-read";
import {uiSize,leading} from "./visual";
import {FileMark} from "./file-mark";
import {VersionPanel} from "./version-panel";
import {revisionChains} from "../shared/lineage";
import {resultKey} from "./turns";
import {useWorkspace} from "@getpaseo/plugin/client";
import {useSimple} from "./display";
import { palette } from "./visual";
import { Icon } from "@getpaseo/plugin/client/ui";
import React, { useState, useEffect } from "react";
import { View, Text, Pressable } from "react-native";
import {
  useRpc,
  useComposers,
  type PluginChatFooterItemProps,
} from "@getpaseo/plugin/client";
import {
  inspectRpc,
  currentRpc,
  copyRpc,
  historyRpc,
  type Item,
} from "../shared/archive";
import { FileLine } from "./results";
import type { Source } from "./provenance";
import { changes } from "./protection";
import { same } from "./versions";
type Props = Pick<PluginChatFooterItemProps, "agentId" | "theme" | "layout"> & {
  grouped?:boolean;
  path: string;
  workspace: string;
  open: () => void;
  openVersion?:(path:string)=>void;
  source: Source;
  written: boolean;
  refresh?:()=>Promise<void>;
  details?:React.ReactNode;
};
export function Delivery({
  agentId,
  theme,
  layout,
  path,
  workspace,
  open,
  source,
  written,refresh,details,openVersion,grouped,
}: Props) {
  const verify=useRpc(reviewRpc);
  const inspect = useRpc(inspectRpc),
    read = useRpc(currentRpc),
    history = useRpc(historyRpc),
    copy = useRpc(copyRpc);
  const space=useWorkspace(workspace);
  const chain=space&&written&&source.parent?revisionChains(space.metadata).find(rows=>rows[rows.length-1].field===resultKey(agentId,path,source.turn)):undefined;
  const [composer] = useComposers({ agentId });
  const [info, set] = useState<Awaited<ReturnType<typeof inspect>>>(),
    [note, say] = useState(""),
    [busy, wait] = useState(false),
    [items, list] = useState<Item[]>(),
    [at, pick] = useState(0);
  const simple=useSimple();
  const [width,measure]=useState(480);
  const compact=grouped&&simple&&width<380;
  const [more, toggleMore]=useState(false);
  const [comparison, compare] = useState<string[]>();
  const c = theme.colors, v=palette(c),
    target = { workspace, path },
    ext = path.split(".").pop()!.toLowerCase(),
    web = layout.platform === "web";
  useEffect(() => {
    let live = true;
    inspect(target)
      .then(async(x) => {
        if(live&&x.status==="ready"&&readablePath.safeParse(path).success){
          const file=await verify({...target,op:"check"});
          if(!live)return;
          if(file.status!=="ready"){say(reviewLabel(file));set({status:"blocked",size:x.size});return}
        }
        if (live) set(x);
      })
      .catch(() => {
        if (live) say(tr("未能核对文件，请刷新。","Could not verify. Refresh to retry."));
      });
    return () => {
      live = false;
    };
  }, [workspace, path]);
  const available = info?.status === "ready",
    canOpen = available || info?.status === "large";
  const label = !info
    ? tr("未核对","Unchecked")
    : available
      ? info.size < 1024
        ? info.size + " B"
        : Math.ceil(info.size / 1024) + " KB"
      : info.status === "large"
        ? tr("超过 5 MiB","Over 5 MiB")
        : info.status === "missing"
          ? tr("文件已移走或删除","Moved or deleted")
          : tr("无法访问","Unavailable");
  function action(title: string, fn: () => void | Promise<void>) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={busy}
        style={{
          minHeight:44,paddingVertical: 8,
          paddingHorizontal: title===tr("打开","Open")?13:7,
          borderRadius: 9,
          backgroundColor: title === tr("打开","Open") ? v.accent : simple?"transparent":c.surface1,
          borderWidth:0,borderColor:v.line,flexDirection:"row",gap:6,alignItems:"center",opacity:busy?.55:1,
        }}
        onPress={async () => {
          compare(undefined);
          say("");
          wait(true);
          try {
            await fn();
          } catch {
            say(tr("操作未完成，请刷新后重试。","Refresh and try again."));
          } finally {
            wait(false);
          }
        }}
      >
        {title===tr("更多操作","More actions")||title===tr("收起更多","Show less")?<Icon name={more?"ChevronUp":"Ellipsis"} size={18} color={c.foregroundMuted}/>:title===tr("打开","Open")?<Icon name="ArrowUpRight" size={14} color={v.onAccent}/>:title===tr("下载","Download")?<Icon name="Download" size={14} color={c.foregroundMuted}/>:title===tr("继续修改","Continue editing")?<Icon name="Pencil" size={14} color={c.foregroundMuted}/>:null}
        {title!==tr("更多操作","More actions")&&title!==tr("收起更多","Show less")&&!(inline&&title===tr("下载","Download"))&&<Text
          style={{
            fontSize:uiSize(theme,13),
            color: title === tr("打开","Open") ? v.onAccent : c.foreground,
          }}
        >
          {title}
        </Text>}
      </Pressable>
    );
  }
  function download(bytes: Uint8Array, prefix = "") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
    a.download = prefix + path.split("/").pop();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  const item = items?.[at];
  const inline=simple&&!more&&width>=460;
  const type=({docx:tr("Word 文档","Word document"),xlsx:tr("Excel 工作簿","Excel workbook"),pptx:tr("演示文稿","Presentation")} as Record<string,string>)[ext]||ext.toUpperCase();
  return (
    <View onLayout={e=>measure(e.nativeEvent.layout.width)} style={{gap:12,padding:grouped?0:14,borderRadius:v.radius,maxWidth:grouped?"100%":simple?620:560,width:"100%",borderWidth:grouped?0:1,borderColor:v.line,backgroundColor:grouped&&!more?"transparent":c.surface0}}>
      {grouped&&!more?<View style={{flexDirection:"row",alignItems:"center",gap:6,paddingVertical:compact?3:5}}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("打开成果 ","Open output ")+path} onPress={()=>canOpen?open():say(label)}
          style={({pressed})=>({flex:1,gap:compact?9:13,flexDirection:"row",alignItems:"center",opacity:pressed?.65:1})}>
          <FileMark path={path} theme={theme} compact={simple||compact}/>
          <View style={{flex:1,gap:5}}>
           <Text style={{fontSize:uiSize(theme,compact?14:15),fontWeight:compact?"500":"600",color:v.ink}} numberOfLines={2}>{path.split("/").pop()}</Text>
           {(!compact||!available||!written||width<330)&&<Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{written?(width<300?tr("文件","Files"):type):tr("回复链接","Reply link")}  ·  {label.replace(" ","\u00a0")}</Text>}
          </View>
        </Pressable>
        {compact&&width>=330&&available&&written&&<Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{label}</Text>}
        {action(tr("更多操作","More actions"),()=>toggleMore(true))}
      </View>:<View style={{gap:10,flexDirection:inline?"row":"column",alignItems:inline?"center":"stretch"}}>
      <FileLine delivery compact showCollection={more}
        blocked={!canOpen}
        agent={agentId}
        path={path}
        origin={written ? "writes" : "links"}
        theme={theme}
        source={source}
        workspace={workspace}
        navigate={() => {}}
        onOpen={() => (canOpen ? open() : say(label))}
        subtitle={[
          written ? (available?tr("任务文件","Task file"):tr("任务记录","Task history")) : tr("回复链接","Reply link"),
          label,
        ].join("  ·  ")}
      />
      <View style={{ flexDirection: "row", gap: 5, flexWrap: "wrap",borderTopWidth:simple?0:1,borderColor:v.line,paddingTop:simple?0:11,alignItems:"center" }}>
        {canOpen && action(tr("打开","Open"), open)}
        {available && (width>=300 || more) &&
          web &&
          action(tr("下载","Download"), async () => download(await read(target)))}
        {canOpen &&
          composer &&
          action(tr("继续修改","Continue editing"), async () => {
            const prefix =
              tr("请继续修改工作区文件 ","Continue editing workspace file ") +
              JSON.stringify(path) +
              tr("，保留原件并另存为新文件。修改要求：",". Keep the original and save a new copy. Changes:");
            if (!composer.prompt.includes(prefix))
              composer.setPrompt(
                composer.prompt + (composer.prompt ? "\n\n" : "") + prefix,
              );
            await composer.focus();
          })}
        {action(more?tr("收起更多","Show less"):tr("更多操作","More actions"),()=>{toggleMore(!more);if(more){list(undefined);compare(undefined);}})}
      </View>
      </View>}
      {chain&&openVersion&&<VersionPanel {...{chain,workspace,theme}} open={openVersion} compact/>}
      {more&&details}
      {more && <View style={{flexDirection:"row",gap:6,flexWrap:"wrap",borderTopWidth:1,borderColor:c.border,paddingTop:6}}>
        {refresh&&action(tr("刷新","Refresh"),refresh)}
        {web &&
          /^(docx|xlsx|pptx|csv|md|txt)$/.test(ext) &&
          action(items ? tr("收起版本","Hide versions") : tr("主机版本","Host versions"), async () => {
            if (items) {
              list(undefined);
              return;
            }
            const result = await history({ ...target, save: false });
            pick(0);
            list(result.rows);
          })}
      </View>}
      {items && canOpen && (
        <Text
          style={{ fontSize:uiSize(theme,12), color: c.foregroundMuted, lineHeight:leading(theme,18) }}
        >
          {tr("切换预览器可在文件标签菜单中选择「Open with…」。","Choose Open with… in the file tab menu to switch viewers.")}</Text>
      )}
      {items &&
        (!item ? (
          <Text style={{ fontSize:uiSize(theme,12), color: c.foregroundMuted }}>
            {tr("暂无主机副本。可在 Folio 文件保护中首次保存。","No host copies. Save one in Folio file protection.")}</Text>
        ) : (
          <View
            style={{
              flexDirection: "row",
              gap: 6,
              flexWrap: "wrap",
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: c.border,
              alignItems: "center",
            }}
          >
            <Text
              style={{
                width: layout.compact ? "100%" : undefined,
                fontSize:uiSize(theme,12),
                color: c.foregroundMuted,
              }}
            >
              {at + 1}/{items.length}　{new Date(item.time).toLocaleString()}
            </Text>
            {items.length > 1 &&
              action(tr("切换版本","Switch version"), () => pick((at + 1) % items.length))}
            {action(tr("下载此版","Download version"), async () =>
              download(await copy({ ...target, id: item.id }), item.time + "-"),
            )}
            {available &&
              action(tr("对比当前","Compare with current"), async () => {
                const a = await copy({ ...target, id: item.id }),
                  b = await read(target);
                if (same(a, b)) {
                  say(tr("所选副本与当前文件完全相同。","This copy matches the current file."));
                  return;
                }
                const diff = await changes(a, b, ext);
                if (diff.old || diff.next) compare([diff.old, diff.next]);
                else say(tr("文件不同，未发现可展示的正文变化。","Files differ. No visible text changes."));
              })}
          </View>
        ))}
      {comparison?.map((value, i) => (
        <View
          key={i}
          style={{
            borderLeftWidth: 3,
            borderColor: i ? "#469b78" : c.border,
            paddingLeft: 10,
            gap: 4,
          }}
        >
          <Text style={{ color: c.foregroundMuted, fontSize:uiSize(theme,12) }}>
            {i ? tr("当前文件","Current file") : tr("所选版本","Selected version")} {tr("· 内容片段","· Excerpt")}</Text>
          <Text
            selectable
            style={{ color: c.foreground, fontSize:uiSize(theme,14), lineHeight:leading(theme,20) }}
          >
            {value.trim().slice(0, 130) || tr("（空）","(empty)")}
            {value.trim().length > 130 ? "…" : ""}
          </Text>
        </View>
      ))}
      {!!note && (
        <Text
          selectable
          style={{ fontSize:uiSize(theme,13), lineHeight:leading(theme,19), color: c.foregroundMuted }}
        >
          {note}
        </Text>
      )}
    </View>
  );
}
