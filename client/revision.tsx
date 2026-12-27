import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import React, { useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView } from "react-native";
import type { PluginFilePanelProps } from "@getpaseo/plugin/client";
import {
  commit,
  localVersions,
  compare,
  replace,
  same,
  type Snapshot,
} from "./versions";
export function Revision({
  file,
  theme,
  host,
  keyId,
  bytes,
  quote,
  proposedText,
  exit,
  finish,
}: {
  file: PluginFilePanelProps["file"];
  theme: PluginFilePanelProps["theme"];
  host: string;
  keyId: string;
  bytes: Uint8Array;
  quote: string;
  proposedText?: string;
  exit: () => void;
  finish: (text: string) => void;
}) {
  const c = theme.colors,
    key = JSON.stringify([host, keyId, file.path]);
  const [base] = useState(bytes),
    [before] = useState(quote),
    [next, set] = useState(proposedText ?? ""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [snapshot, preview] = useState<Snapshot>(),
    [rows, history] = useState<Snapshot[]>([]),
    [index, pick] = useState(0),
    [confirm, ask] = useState(false),
    [ready, done] = useState(false);
  const restoring = !before;
  React.useEffect(() => {
    if (!restoring) return;
    let live = true;
    localVersions
      .read(key)
      .then((r) => {
        if (live) {
          history(r);
          done(true);
        }
      })
      .catch(() => fail(tr("本地版本库不可用。","Local history unavailable.")));
    return () => {
      live = false;
    };
  }, [key, restoring]);
  const selected = rows[index];
  React.useEffect(() => {
    if (!selected) return;
    let live = true;
    preview(undefined);
    ask(false);
    fail("");
    compare(base, selected.before)
      .then((s) => {
        if (live) preview(s);
      })
      .catch(() => {
        if (live) fail(tr("无法对比正文。","Cannot compare text."));
      });
    return () => {
      live = false;
    };
  }, [selected, base]);
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([new Uint8Array(selected.before)], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    a.download =
      file.name.replace(/\.docx$/i, "") +
      tr("-历史副本-","-history-") +
      selected.time +
      ".docx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function run() {
    if (busy || !valid) return;
    if (restoring && !confirm) {
      ask(true);
      return;
    }
    wait(true);
    fail("");
    try {
      if (!snapshot) {
        const after = await replace(base, before, next);
        preview({ before: base, after, old: before, next, time: Date.now() });
      } else {
        await commit(key, file, { ...snapshot, time: Date.now() });
        finish(restoring ? tr("已恢复修改前的文件","Original restored") : tr("已保存，可在版本记录中查看","Saved in version history"));
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : tr("保存失败，请核对文件。","Save failed. Check file."));
    } finally {
      wait(false);
    }
  }
  const unchanged = selected && same(base, selected.before);
  const valid =
    same(bytes, base) &&
    (!restoring ||
      (snapshot &&
        !unchanged &&
        same(base, rows[0].after) &&
        same(snapshot.after, selected.before)));
  const text = { color: c.foreground, fontSize:uiSize(theme,15), lineHeight:leading(theme,25) };
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.surface1 }}
      contentContainerStyle={{ padding: 16, gap: 14 }}
    >
      <Text style={{ color: c.foreground, fontWeight: "600", fontSize:uiSize(theme,18) }}>
        {restoring ? tr("版本记录","Versions") : snapshot ? tr("核对修改","Review edits") : tr("替换选文","Replace selection")}
      </Text>
      <Text style={{ color: c.foregroundMuted }}>{file.name}</Text>
      {restoring && rows.length > 0 && (
        <>
          <Text style={{ color: c.foregroundMuted, fontSize:uiSize(theme,13) }}>
            {tr("此浏览器保留最近 10 次操作前的副本 · 仅对比正文","Last 10 backups in this browser · Text comparison only")}</Text>
          <ScrollView
            horizontal
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8 }}
          >
            {rows.map((r, i) => (
              <Pressable
                accessibilityRole="button"
                key={i}
                disabled={busy}
                onPress={() => pick(i)}
                style={{
                  borderRadius: 9,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: i === index ? "#469b78" : c.border,
                  backgroundColor: i === index ? c.surface2 : c.surface1,
                  gap: 5,
                }}
              >
                <Text style={{ color: c.foreground, fontWeight: "600" }}>
                  {r.pending
                    ? tr("未确认写入前","Before unconfirmed write")
                    : i === 0
                      ? tr("上次操作前","Before last edit")
                      : i + 1 + tr(" 次操作前"," edits ago")}
                </Text>
                <Text style={{ fontSize:uiSize(theme,12), color: c.foregroundMuted }}>
                  {new Date(r.time).toLocaleString()}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={download}>
            <Text style={{ color: c.foreground, fontWeight: "500" }}>
              {tr("下载此版副本，另行编辑 ↓","Download this copy to edit separately ↓")}</Text>
          </Pressable>
        </>
      )}
      {restoring && !selected && (
        <Text style={text}>
          {ready ? tr("此浏览器没有该文件的修改记录。","No history here for this file.") : tr("正在读取…","Loading…")}
        </Text>
      )}
      {(snapshot || !restoring) && (
        <>
          {snapshot && !restoring && (
            <Text style={{ color: c.foregroundMuted }}>
              {new Date(snapshot.time).toLocaleString()}
            </Text>
          )}
          <Text style={{ color: c.foregroundMuted }}>
            {restoring ? tr("当前正文","Current text") : tr("修改前","Before")}
          </Text>
          <Text selectable style={text}>
            {snapshot ? snapshot.old || tr("（无正文差异）","(No text changes)") : before}
          </Text>
          <Text style={{ color: c.foregroundMuted }}>
            {restoring ? tr("所选版本","Selected version") : tr("修改后","After")}
          </Text>
          {snapshot ? (
            <Text
              selectable
              style={{
                ...text,
                padding: 12,
                borderLeftWidth: 3,
                borderColor: "#469b78",
                backgroundColor: c.surface0,
              }}
            >
              {snapshot.next || tr("（无正文差异）","(No text changes)")}
            </Text>
          ) : (
            <TextInput
              accessibilityLabel={tr("替换文字","Replacement")}
              multiline
              value={next}
              onChangeText={set}
              placeholder={tr("输入或粘贴修改后的单段文字","Enter or paste a replacement paragraph")}
              placeholderTextColor={c.foregroundMuted}
              style={{
                ...text,
                borderRadius: 8,
                padding: 12,
                minHeight: 122,
                backgroundColor: c.surface0,
                textAlignVertical: "top",
              }}
            />
          )}
          <Text style={{ color: c.foregroundMuted, lineHeight:leading(theme,21) }}>
            {unchanged
              ? tr("当前文件与所选版本相同。","Current file matches selection.")
              : !valid
                ? tr("文件与此版本不一致，无法写入。","Version mismatch. Cannot write.")
                : restoring
                  ? tr("恢复会替换完整文件，包括格式和图片。当前文件会先备份。","Restoring replaces the entire file including formatting and images. A backup is made first.")
                  : tr("接受后将修改原文件。此浏览器保留最近 10 次操作前的副本。","Accepting edits the original. The latest 10 backups stay in this browser.")}
          </Text>
          {valid && (
            <Pressable
              disabled={busy}
              accessibilityRole="button"
              onPress={run}
              style={{
                backgroundColor: "#206653",
                padding: 13,
                borderRadius: 9,
              }}
            >
              <Text style={{ color: "white", textAlign: "center" }}>
                {busy
                  ? tr("处理中…","Working…")
                  : restoring
                    ? confirm
                      ? tr("确认替换当前文件","Confirm file replacement")
                      : tr("恢复到此版","Restore this version")
                    : snapshot
                      ? tr("接受并保存","Accept and save")
                      : tr("预览修改","Preview edits")}
              </Text>
            </Pressable>
          )}
          {snapshot && !restoring && (
            <Pressable disabled={busy} onPress={() => preview(undefined)}>
              <Text style={text}>{tr("继续编辑","Keep editing")}</Text>
            </Pressable>
          )}
        </>
      )}
      {!!error && <Text style={{ color: c.statusDanger }}>{error}</Text>}
      <Pressable accessibilityRole="button" disabled={busy} onPress={exit}>
        <Text style={text}>{proposedText ? tr("保留原文","Keep original") : tr("返回文档","Back to document")}</Text>
      </Pressable>
    </ScrollView>
  );
}
