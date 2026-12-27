import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRpc, type PluginFilePanelProps } from "@getpaseo/plugin/client";
import { historyRpc, copyRpc, type Item } from "../shared/archive";
import { same } from "./versions";
export function HostHistory({
  workspace,
  path,
  file,
  theme,
}: {
  workspace: string;
  path: string;
  file: PluginFilePanelProps["file"];
  theme: PluginFilePanelProps["theme"];
}) {
  const list = useRpc(historyRpc),
    copy = useRpc(copyRpc);
  const [rows, set] = useState<Item[]>([]),
    [paused, pause] = useState(false),
    [note, say] = useState(""),
    [busy, wait] = useState(false),
    [open, toggle] = useState(false);
  const c = theme.colors;
  async function refresh(save = false, mode?: "pause" | "resume") {
    wait(true);
    say("");
    try {
      const { rows: items, paused } = await list({
        workspace,
        path,
        save,
        mode,
      });
      pause(paused);
      set(items);
      if (save) {
        const bytes = await copy({ workspace, path, id: items[0].id });
        if (!same(bytes, await file.readBytes())) throw Error();
        say(tr("已核对主机副本，可开始修改。","Host copy verified. Ready to edit."));
      }
    } catch {
      say(tr("主机版本未能核对，请刷新或使用本地备份。","Host version unverified. Refresh or use a local backup."));
    } finally {
      wait(false);
    }
  }
  async function download(item: Item) {
    wait(true);
    say("");
    try {
      const bytes = await copy({ workspace, path, id: item.id });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
      a.download = item.time + "-" + file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      say(tr("无法下载，请刷新主机记录。","Refresh host history to download."));
    } finally {
      wait(false);
    }
  }
  function button(label: string, action: () => void) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={action}
        style={{ padding: 9, borderRadius: 7, backgroundColor: c.surface2 }}
      >
        <Text style={{ color: c.foreground, fontSize:uiSize(theme,13) }}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <View
      style={{
        borderTopWidth: 1,
        borderColor: c.border,
        paddingTop: 14,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ color: c.foreground, fontSize:uiSize(theme,16), fontWeight: "600" }}>
          {tr("主机版本","Host versions")}</Text>
        {button(open ? tr("收起","Collapse") : tr("查看主机版本","View host versions"), () => {
          toggle(!open);
          if (!open) void refresh();
        })}
      </View>
      {open && (
        <>
          <Text
            style={{ color: c.foregroundMuted, fontSize:uiSize(theme,13), lineHeight:leading(theme,21) }}
          >
            {tr("首次保存后，同一主机上的工作区客户端可下载最近 10\n            版。可识别的助手写入会在回合结束后尝试留存。副本未单独加密。","After saving, clients on this host can download the latest 10 versions. Detected agent writes may be saved at turn end. Copies have no separate encryption.")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {button(tr("保存到主机","Save to host"), () => void refresh(true))}
            {button(tr("刷新主机记录","Refresh host history"), () => void refresh())}
            {!!rows.length &&
              button(
                paused ? tr("恢复自动留存","Resume automatic copies") : tr("暂停自动留存","Pause automatic copies"),
                () => void refresh(false, paused ? "resume" : "pause"),
              )}
          </View>
          {paused && (
            <Text style={{ color: c.foregroundMuted }}>
              {tr("已暂停自动留存，仍可手动保存。","Automatic copies paused. You can still save manually.")}</Text>
          )}
          {!!(note || busy) && (
            <Text style={{ color: c.foregroundMuted }}>
              {busy ? tr("正在核对…","Checking…") : note}
            </Text>
          )}
          {rows.map((r) => (
            <View
              key={r.id}
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: c.foreground }}>
                  {new Date(r.time).toLocaleString()}　·　{r.size} B
                </Text>
                <Text
                  selectable
                  style={{ color: c.foregroundMuted, fontSize:uiSize(theme,12) }}
                >
                  {r.turn ? tr("回合结束时观察到 · ","Detected at turn end · ") + r.turn : tr("手动保存","Save manually")}
                </Text>
              </View>
              {button(tr("下载副本","Download copy"), () => void download(r))}
            </View>
          ))}
        </>
      )}
    </View>
  );
}
