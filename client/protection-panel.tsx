import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import { HostHistory } from "./host-history";
import React, { useEffect, useState, useRef } from "react";
import { Text, Pressable, View, ScrollView } from "react-native";
import {
  useWorkspace,
  type PluginFilePanelProps,
} from "@getpaseo/plugin/client";
import { stage } from "./tasks";
import { officePath } from "./reply-files";
import { checkpoint, changes } from "./protection";
import { commit, same, type Snapshot, localVersions } from "./versions";
export function Protection(p: PluginFilePanelProps) {
  const id = JSON.stringify([
    "protection",
    p.host.id,
    p.workspaceId,
    p.file.path,
  ]);
  return <Panel key={id} id={id} {...p} />;
}
function Panel({
  id,
  host,
  file,
  workspaceId,
  theme,
  layout,
}: PluginFilePanelProps & { id: string }) {
  const dir = useWorkspace(workspaceId, (w) =>
    w.hostId === host.id ? w.directory : null,
  );
  const prefix = dir?.replaceAll("\\", "/").replace(/\/$/, "") + "/",
    absolute = file.path.replaceAll("\\", "/");
  const path =
    dir && absolute.startsWith(prefix) ? absolute.slice(prefix.length) : "";
  const c = theme.colors;
  const [rows, set] = useState<Snapshot[]>([]),
    [index, pick] = useState(1),
    [message, say] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [confirm, ask] = useState(false),
    [diff, show] = useState<{ old: string; next: string }>();
  const seq = useRef(0);
  const current = rows[0]?.after,
    selected = rows[index] ?? rows[0];
  const changed = selected && !same(current, selected.after);
  async function refresh(start = false) {
    const n = ++seq.current;
    wait(true);
    ask(false);
    fail("");
    say("");
    try {
      if (!path || officePath(path) !== path || layout.platform !== "web")
        throw Error(tr("请在 Web 工作区内打开支持的文件。","Open a supported file in the web workspace."));
      const list = await checkpoint(id, file, start);
      if (n !== seq.current) return;
      set(list);
      pick(1);
      if (start) {
        stage(host.id, workspaceId, {
          name: file.name,
          text: tr("请修改工作区文件 ","Edit workspace file ") + JSON.stringify(path) + tr("。修改要求：",". Changes:"),
        });
        say(tr("原件已保存。回到本工作区对话，点击「插入引用」并补充修改要求。","Original saved. Insert the quote into a workspace chat and add instructions."));
      }
    } catch (e) {
      if (n === seq.current) {
        fail(e instanceof Error ? e.message : tr("读取失败，请重试。","Read failed. Retry."));
        set(await localVersions.read(id).catch(() => []));
      }
    } finally {
      if (n === seq.current) wait(false);
    }
  }
  useEffect(() => {
    void refresh();
    const stop = file.watch(() => void refresh());
    return () => {
      ++seq.current;
      stop();
    };
  }, [id, dir, file]);
  useEffect(() => {
    let live = true;
    show(undefined);
    ask(false);
    if (changed)
      changes(selected.after, current, file.extension)
        .then((x) => {
          if (live) show(x);
        })
        .catch(() => {
          if (live) show({ old: "", next: "" });
        });
    return () => {
      live = false;
    };
  }, [selected, current]);
  async function restore() {
    if (!confirm) {
      ask(true);
      return;
    }
    wait(true);
    ask(false);
    try {
      await commit(id, file, {
        before: current,
        after: selected.after,
        time: Date.now(),
        old: "",
        next: "",
      });
      await refresh();
      say(tr("已恢复，恢复前的文件仍在记录中。","Restored. Previous file kept in history."));
    } catch (e) {
      fail(e instanceof Error ? e.message : tr("恢复失败，请刷新核对。","Restore failed. Refresh to check."));
      wait(false);
    }
  }
  const muted = { color: c.foregroundMuted, fontSize:uiSize(theme,13), lineHeight:leading(theme,20) };
  const normal = { color: c.foreground, fontSize:uiSize(theme,15), lineHeight:leading(theme,24) };
  function action(label: string, onPress: () => void, primary = false) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={{
          paddingHorizontal: 14,
          paddingVertical: 9,
          borderRadius: 8,
          backgroundColor: primary ? "#206653" : c.surface2,
          opacity: busy ? 0.55 : 1,
        }}
        onPress={onPress}
      >
        <Text
          style={{
            fontSize:uiSize(theme,14),
            color: primary ? "white" : c.foreground,
            fontWeight: "500",
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.surface1 }}
      contentContainerStyle={{ padding: 22, gap: 16 }}
    >
      <Text style={{ ...normal, fontWeight: "600", fontSize:uiSize(theme,20) }}>
        {file.name}
      </Text>
      <Text style={muted}>
        {rows.length
          ? tr("本地版本 · ","Local versions · ") + rows.length + tr(" 条记录"," records")
          : tr("此浏览器暂无本地副本。","No copies in this browser.")}
        　{tr("本地保留最近 10\n        条。面板打开时记录检测到的变化，重新打开时核对当前文件。","The latest 10 copies stay here. Changes are tracked while open and checked on reopening.")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {action(tr("备份并准备修改","Back up and edit"), () => void refresh(true), true)}
        {action(tr("刷新","Refresh"), () => void refresh())}
      </View>
      {!!path && layout.platform === "web" && (
        <HostHistory
          workspace={workspaceId}
          path={path}
          file={file}
          theme={theme}
        />
      )}
      {!!message && <Text style={normal}>{message}</Text>}
      {!!error && <Text style={{ color: c.statusDanger }}>{error}</Text>}
      {!!selected && (
        <>
          <ScrollView
            horizontal
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 9 }}
          >
            {rows.map((r, i) => (
              <Pressable
                key={i}
                disabled={busy}
                accessibilityRole="button"
                onPress={() => {
                  ask(false);
                  pick(i);
                }}
                style={{
                  borderWidth: 1,
                  borderColor: r === selected ? "#469b78" : c.border,
                  backgroundColor: r === selected ? c.surface2 : c.surface1,
                  borderRadius: 9,
                  padding: 12,
                  gap: 4,
                }}
              >
                <Text style={{ ...normal, fontWeight: "600" }}>
                  {r.pending
                    ? tr("待核对","To verify")
                    : i === 0
                      ? tr("最新记录","Latest")
                      : i + tr(" 次变化前"," changes ago")}
                </Text>
                <Text style={muted}>{new Date(r.time).toLocaleString()}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {changed &&
            !error &&
            (!diff ? (
              <Text style={muted}>{tr("正在比较…","Comparing…")}</Text>
            ) : diff.old || diff.next ? (
              <View style={{ gap: 12 }}>
                {[
                  [tr("所选版本","Selected version"), diff.old],
                  [tr("最新记录","Latest"), diff.next],
                ].map(([title, value], i) => (
                  <View
                    key={title}
                    style={{
                      gap: 6,
                      borderLeftWidth: 3,
                      borderColor: i ? "#469b78" : c.border,
                      padding: 12,
                      backgroundColor: c.surface0,
                    }}
                  >
                    <Text style={muted}>{title}</Text>
                    <Text selectable style={normal}>
                      {value.slice(0, 800) || tr("（空）","(empty)")}
                      {value.length > 800 ? "…" : ""}
                    </Text>
                  </View>
                ))}
                <Text style={muted}>
                  {tr("仅显示内容差异片段，格式、图片等变化未列出。","Text changes only. Images and formatting excluded.")}</Text>
              </View>
            ) : (
              <Text style={normal}>
                {tr("文件字节不同，未提取到可显示的内容差异。","File bytes differ. No visible changes extracted.")}</Text>
            ))}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {action(tr("下载所选副本","Download selected copy"), () => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob([new Uint8Array(selected.after)]),
              );
              a.download = selected.time + "-" + file.name;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 30000);
            })}
            {changed &&
              !error &&
              !!diff &&
              action(confirm ? tr("确认替换完整文件","Confirm full file replacement") : tr("恢复此版","Restore version"), restore)}
            {confirm && action(tr("取消","Cancel"), () => ask(false))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

export function Backups({close,...props}:PluginFilePanelProps & {close:()=>void}){
 return <View style={{flex:1}}>
   <Pressable accessibilityRole="button" onPress={close} style={{padding:14,backgroundColor:props.theme.colors.surface1}}>
    <Text style={{fontSize:uiSize(props.theme,14),color:props.theme.colors.foreground}}>{tr("返回文档","Back to document")}</Text>
   </Pressable>
   <Protection {...props}/>
 </View>;
}
