import {tr} from "./lang";
import {palette,uiSize,leading} from "./visual";
import { Icon } from "@getpaseo/plugin/client/ui";
import { PluginInventory,SessionCapabilityCard } from "./plugin-ecosystem";
import { Readiness } from "./setup";
import React, { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import {
  useAgent,
  useAgents,
  useWorkspace,
  usePaseo,
  useComposers,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
type PaseoAgentCommandsResult = Awaited<ReturnType<ReturnType<ReturnType<typeof usePaseo>["agents"]["ref"]>["commands"]>>;
type Props = Pick<PluginScreenProps, "host" | "theme" | "navigation"> & {
  term: string;
};
type Cmd = PaseoAgentCommandsResult["commands"][number];
export function Capabilities(props: Props) {
  const c = props.theme.colors,v=palette(c);
  const [filter,search]=useState("");
  const [advanced,showAdvanced]=useState(false);
  const agents = useAgents({
    where: (a) =>
      a.hostId === props.host.id && !a.background && a.status !== "closed",
    orderBy: ["lastActivityAt", "desc"],
  });
  const muted = { fontSize:uiSize(props.theme,13), color: c.foregroundMuted, lineHeight:leading(props.theme,20) };
  const title = {
    fontSize:uiSize(props.theme,17),
    color: c.foreground,
    fontWeight: "600" as const,
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={{...v.panel,gap:10,padding:18}}>
        <Text style={{fontWeight:"600",fontSize:uiSize(props.theme,16),color:c.foreground}}>{tr("字体与阅读","Text and reading")}</Text>
        <Text style={{fontSize:uiSize(props.theme,14),color:c.foreground}}>{tr("界面","Interface ")}{props.theme.fontSize?.base??14} {tr("· 正文","· Content ")}{props.theme.fontSize?.content??15}</Text>
        <Text style={{fontSize:uiSize(props.theme,14),color:v.muted,lineHeight:leading(props.theme,22)}}>{tr("在 Paseo 设置 → 外观 中调整界面和内容字体。对话中可临时放大正文，文档可单独缩放。","Adjust interface and content sizes in Paseo Settings → Appearance. Chat text and documents also have temporary zoom controls.")}</Text>
      </View>
      <Readiness host={props.host} theme={props.theme} />
      <Pressable accessibilityRole="button" accessibilityState={{expanded:advanced}} onPress={()=>showAdvanced(!advanced)} style={{flexDirection:"row",gap:10,alignItems:"center",...v.panel,padding:18}}>
        <Icon name="SlidersHorizontal" size={17} color={c.foregroundMuted}/>
        <Text style={{flex:1,fontSize:uiSize(props.theme,15),color:c.foreground}}>{tr("插件与高级设置","Plugins and advanced settings")}</Text>
        <Icon name={advanced?"ChevronUp":"ChevronDown"} size={16} color={c.foregroundMuted}/>
      </Pressable>
      {advanced&&<><PluginInventory host={props.host} theme={props.theme} />
      <Text style={{ ...title, marginTop: 8 }}>{tr("对话中的工具","Chat tools")}</Text>
      {!agents.length && (
        <Text style={muted}>{tr("打开一个对话后，即可查看已加载的技能与命令。","Open a chat to see its skills and commands.")}</Text>
      )}
      {!!agents.length&&<TextInput accessibilityLabel={tr("筛选对话工具","Filter chat tools")} placeholder={tr("按名称查找技能或工具","Find skills or tools by name")} value={filter} onChangeText={search} style={{color:c.foreground,backgroundColor:c.surface1,padding:10,borderRadius:8}}/>}
      {agents.map((ref) => (
        <Session key={ref.key} {...props} term={filter.trim().toLocaleLowerCase()} id={ref.id} />
      ))}</>}
    </View>
  );
}
function Session(props: Props & { id: string }) {
  const a = useAgent(props.id),
    c = props.theme.colors;
  const [open, toggle] = useState(false);
  if (!a || a.hostId !== props.host.id) return null;
  return (
    <View
      style={{
        paddingVertical: 12,
        borderTopWidth: 1,
        borderColor: c.border,
        gap: 14,
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => toggle(!open)}
        style={{ gap: 7 }}
      >
        <Text
          numberOfLines={2}
          style={{ color: c.foreground, fontSize:uiSize(props.theme,15), fontWeight: "500" }}
        >
          {a.title || a.provider}
        </Text>
        <Text style={{ color: c.foregroundMuted, fontSize:uiSize(props.theme,13) }}>
          {a.cwd.split(/[\\/]/).pop()}　·　{a.provider}　·　
          {open ? tr("收起","Collapse") : tr("查看技能与工具","View skills and tools")}
        </Text>
      </Pressable>
      {open && (
        <><SessionCapabilityCard host={props.host} theme={props.theme} workspace={a.workspaceId} id={a.id} />
        <Catalog
          key={a.workspaceId + a.provider}
          {...props}
          workspace={a.workspaceId}
          provider={a.provider}
        /></>
      )}
    </View>
  );
}
function Catalog({
  workspace,
  id,
  provider,
  theme,
  term,
  host,
}: Props & { workspace: string; id: string; provider: string }) {
  const api = usePaseo(),
    w = useWorkspace(workspace),
    [composer] = useComposers({ agentId: id }),
    c = theme.colors;
  const [commands, set] = useState<Cmd[]>([]),
    [tools, update] = useState<string[]>([]),
    [state, say] = useState(tr("查询中…","Loading…")),
    [mcp, report] = useState(tr("查询中…","Loading…")),
    [rev, refresh] = useState(0),
    [notice, notify] = useState("");
  useEffect(() => {
    let live = true;
    const agent = api.agents.ref(id);
    set([]);
    update([]);
    say(tr("查询中…","Loading…"));
    report(tr("查询中…","Loading…"));
    notify("");
    const timer = setTimeout(() => {
      if (live) {
        say((s) => (s === tr("查询中…","Loading…") ? tr("查询超时，请刷新","Timed out. Refresh to retry.") : s));
        report((s) => (s === tr("查询中…","Loading…") ? tr("查询超时，请刷新","Timed out. Refresh to retry.") : s));
      }
    }, 15000);
    agent
      .commands()
      .then((r) => {
        if (!live) return;
        if (r.agentId !== id || r.error) throw Error();
        set(r.commands);
        say(r.commands.length ? "" : tr("当前会话未返回技能或命令","No skills or commands reported"));
      })
      .catch(() => {
        if (live) say(tr("无法读取技能和命令，请检查助手会话。","Cannot load commands. Check this session."));
      });
    agent.timeline
      .refetch({ direction: "tail", projection: "projected", limit: 80 })
      .then((r) => {
        if (!live) return;
        if (r.error || r.agentId !== id || r.gap || r.staleCursor)
          throw Error();
        const latest = new Map<string, string>();
        for (const e of [...r.entries].sort(
          (a, b) => b.seqStart - a.seqStart,
        )) {
          if (
            e.seqStart < (r.activeSegmentStartSeq ?? 0) ||
            r.retirements?.some(
              (t) => e.seqEnd >= t.retireFromSeq && e.seqStart < t.seq,
            )
          )
            continue;
          const item = e.item;
          if (item.type === "provider_switch") break;
          if (item.type !== "tool_call" || !item.mcp) continue;
          const k = item.mcp.server + " / " + item.mcp.tool;
          if (!latest.has(k))
            latest.set(
              k,
              item.status === "completed"
                ? tr("成功","Succeeded")
                : item.status === "running"
                  ? tr("执行中","Running")
                  : tr("未完成","Incomplete"),
            );
        }
        update([...latest].map(([k, v]) => k + " · " + v));
        report(latest.size ? "" : tr("最近 80 条记录中未发现 MCP 调用。","No MCP calls in the latest 80 events."));
      })
      .catch(() => {
        if (live) report(tr("暂时无法读取调用记录","Tool activity unavailable"));
      });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [api, id, rev]);
  const key = (cmd: Cmd) =>
    "folio.pin." + JSON.stringify([provider, cmd.kind || "command", cmd.name]);
  const pinned = (cmd: Cmd) => w?.metadata[key(cmd)] === true;
  const muted = { color: c.foregroundMuted, fontSize:uiSize(theme,13), lineHeight:leading(theme,20) };
  const [preferredTab, select] = useState<number>();
  const count = commands.filter((v) => v.kind === "skill").length;
  const tab=preferredTab??(count?0:commands.length?1:tools.length?2:0);
  const selected = commands
    .filter((v) =>
      tab === 0 ? v.kind === "skill" : tab === 1 ? v.kind !== "skill" : false,
    )
    .filter((v) => (v.name + " " + v.description).toLowerCase().includes(term))
    .sort((a, b) => Number(pinned(b)) - Number(pinned(a)));
  return (
    <View
      style={{
        gap: 12,
        paddingVertical: 8,
        backgroundColor: c.surface0,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View
          style={{ flexDirection: "row", gap: 14, flexWrap: "wrap", flex: 1 }}
        >
          {[
            tr("技能 ","Skill ") + count,
            tr("命令 ","Command ") + (commands.length - count),
            "MCP " + tools.length,
          ].map((v, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityState={{ selected: tab === i }}
              onPress={() => {
                select(i);
                notify("");
              }}
              style={{
                minHeight:44,justifyContent:"center",borderBottomWidth: 2,
                borderColor: tab === i ? c.foreground : "transparent",
                paddingBottom: 6,
              }}
            >
              <Text
                style={{
                  fontWeight: "600",
                  color: tab === i ? c.foreground : c.foregroundMuted,
                }}
              >
                {v}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" style={{minHeight:44,justifyContent:"center"}} onPress={() => refresh(rev + 1)}>
          <Text style={muted}>{tr("刷新","Refresh")}</Text>
        </Pressable>
      </View>
      {tab !== 2 && !!state && <Text style={muted}>{state}</Text>}
      {tab !== 2 && !state && !selected.length && (
        <Text style={muted}>{tr("未找到匹配项","No matches")}</Text>
      )}
      {!!notice && <Text style={muted}>{notice}</Text>}
      {selected.map((cmd) => (
        <View
          key={key(cmd)}
          style={{
            gap: 6,
            borderTopWidth: 1,
            borderColor: c.border,
            paddingVertical: 9,
          }}
        >
          <Text style={{ color: c.foreground }}>
            {cmd.kind === "skill" ? tr("技能","Skill") : tr("命令","Command")}　{cmd.name}
          </Text>
          <Text numberOfLines={3} style={muted}>
            {cmd.description}
          </Text>
          <View style={{ flexDirection: "row", gap: 18 }}>
            <Pressable
              accessibilityRole="button"
              onPress={async () => {
                if (!w || w.hostId !== host.id) return;
                try {
                  await api.workspaces
                    .ref(w.ref)
                    .setMetadata({ [key(cmd)]: pinned(cmd) ? null : true });
                  notify("");
                } catch {
                  notify(tr("保存失败，请刷新","Save failed. Refresh to retry."));
                }
              }}
            >
              <Text style={muted}>
                {pinned(cmd) ? tr("取消置顶","Unpin") : tr("工作区置顶","Pin to workspace")}
              </Text>
            </Pressable>
            {composer && (
              <Pressable
                accessibilityRole="button"
                onPress={async () => {
                  if (composer.prompt.trim()) {
                    notify(tr("已有草稿，请先处理草稿。","Finish your current draft first."));
                    return;
                  }
                  if (!/^[\w.:/-]+$/u.test(cmd.name)) {
                    notify(tr("请在原对话中选择此项","Select this item in the original chat."));
                    return;
                  }
                  try {
                    composer.setPrompt(
                      cmd.kind === "skill"
                        ? tr("请使用技能 ","Use the skill ") + cmd.name + tr(" 处理以下任务："," for this task:")
                        : "/" + cmd.name.replace(/^\//, "") + " ",
                    );
                    await composer.focus();
                  } catch {
                    notify(tr("请在原对话中检查草稿","Check the draft in the original chat."));
                  }
                }}
              >
                <Text style={{ color: c.foreground }}>{tr("写入草稿 →","Insert into draft →")}</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
      {tab === 2 && (
        <>
          {" "}
          <Text
            style={{ color: c.foreground, fontWeight: "600", marginTop: 6 }}
          >
            {tr("近期调用 · 每个工具仅显示最后一次状态","Recent calls · Latest status per tool")}</Text>
          {!mcp && !tools.some((t) => t.toLowerCase().includes(term)) && (
            <Text style={muted}>{tr("未找到匹配项","No matches")}</Text>
          )}{" "}
          {!!mcp && <Text style={muted}>{mcp}</Text>}
          {tools
            .filter((t) => t.toLowerCase().includes(term))
            .map((t) => (
              <Text key={t} style={muted}>
                {t}
              </Text>
            ))}
        </>
      )}{" "}
    </View>
  );
}
