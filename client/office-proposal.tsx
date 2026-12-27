import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import React, { useState, useRef } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import {
  useRpc,
  useWorkspace,
  type PluginChatFooterItemProps,
} from "@getpaseo/plugin/client";
import { officeRpc, type OfficeSpec } from "../shared/office-task";
import { Delivery } from "./delivery";
import { resultKey } from "./turns";
import type { Source } from "./provenance";
type Props = Pick<PluginChatFooterItemProps, "agentId" | "theme" | "layout"> & {
  spec: OfficeSpec;
  workspace: string;
  source: Source;
  open: () => void;
};
export function OfficeProposal({
  spec,
  workspace,
  source,
  agentId,
  theme,
  layout,
  open,
}: Props) {
  const run = useRpc(officeRpc),
    w = useWorkspace(workspace),
    c = theme.colors;
  const [busy, wait] = useState(false),
    [result, set] = useState(false),
    [detail, show] = useState(false),
    [error, say] = useState("");
  const lock = useRef(false);
  const saved = w?.metadata[resultKey(agentId, spec.name, source.turn)] as
    { origin?: string } | undefined;
  const delivered = result || saved?.origin === "writes";
  const src: Source = {
    ...source,
    inputs: [
      ...new Set([
        ...source.inputs,
        ...("source" in spec ? [spec.source] : []),
      ]),
    ],
    parent: "source" in spec ? spec.source : source.parent,
  };
  const label =
    spec.kind === "docx"
      ? "Word · " + spec.blocks.length + tr(" 个内容段"," sections")
      : spec.kind === "xlsx"
        ? "Excel · " + spec.sheets.length + tr(" 个工作表"," sheets")
        : spec.kind === "pptx"
          ? "PowerPoint · " + spec.slides.length + tr(" 页"," pages")
          : spec.kind === "replace"
            ? tr("精确文字修改 · ","Text edits · ") + spec.source
            : tr("单元格修改 · ","Cell edits · ") + spec.sheet + " " + spec.cell;
  const button = (name: string, fn: () => void, primary = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={fn}
      style={{
        backgroundColor: primary ? c.foreground : c.surface2,
        padding: 9,
        borderRadius: 8,
        opacity: busy ? 0.5 : 1,
      }}
    >
      <Text style={{ fontSize:uiSize(theme,13), color: primary ? c.surface0 : c.foreground }}>
        {name}
      </Text>
    </Pressable>
  );
  if (delivered)
    return (
      <Delivery
        path={spec.name}
        written={true}
        open={open}
        workspace={workspace}
        agentId={agentId}
        source={src}
        theme={theme}
        layout={layout}
      />
    );
  return (
    <View
      style={{
        borderTopWidth: 1,
        borderColor: c.border,
        paddingTop: 10,
        gap: 8,
      }}
    >
      <Text style={{ color: c.foreground, fontSize:uiSize(theme,15), fontWeight: "600" }}>
        {spec.name}
      </Text>
      <Text style={{ color: c.foregroundMuted, fontSize:uiSize(theme,13) }}>
        {label} {tr("· 待生成新文件","· New file pending")}</Text>
      {detail && (
        <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }}>
          <Text
            selectable
            style={{ color: c.foreground, fontSize:uiSize(theme,12), lineHeight:leading(theme,18) }}
          >
            {summary(spec)}
          </Text>
        </ScrollView>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {button(detail ? tr("收起内容","Hide content") : tr("查看方案","View proposal"), () => show(!detail))}
        {button(
          busy ? tr("生成中…","Creating…") : tr("确认生成文件","Confirm and create"),
          async () => {
            if (lock.current) return;
            lock.current = true;
            wait(true);
            say("");
            try {
              await run({ workspace, agent: agentId, turn: source.turn, spec });
              set(true);
            } catch {
              say(
                tr("未生成文件。请检查文件名是否已存在、原文是否变化或工作区权限。","Check for duplicate names, changed sources and workspace permissions."),
              );
            } finally {
              lock.current = false;
              wait(false);
            }
          },
          true,
        )}
      </View>
      {!!error && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: "#b66a42", fontSize:uiSize(theme,13) }}
        >
          {error}
        </Text>
      )}
    </View>
  );
}

function summary(s: OfficeSpec): string {
  if (s.kind === "docx")
    return (
      s.title +
      "\n\n" +
      s.blocks
        .map((b) => (b.kind === "heading" ? "【" + b.text + "】" : b.text))
        .join("\n")
    );
  if (s.kind === "pptx")
    return s.slides
      .map(
        (slide, i) =>
          tr("第 ","Page ") +
          (i + 1) +
          tr(" 页  "," page  ") +
          slide.title +
          "\n" +
          slide.bullets.map((x) => "• " + x).join("\n"),
      )
      .join("\n\n");
  if (s.kind === "xlsx")
    return s.sheets
      .map(
        (sheet) =>
          sheet.name +
          " · " +
          sheet.rows.length +
          tr(" 行\n"," row\n") +
          sheet.rows
            .slice(0, 8)
            .map((r) =>
              r
                .map((v) =>
                  v === null
                    ? ""
                    : typeof v === "object"
                      ? "=" + v.formula
                      : String(v),
                )
                .join("  |  "),
            )
            .join("\n") +
          (sheet.rows.length > 8
            ? tr("\n其余 ","\nRemaining ") + (sheet.rows.length - 8) + tr(" 行将在文件中生成"," rows will be included in the file")
            : ""),
      )
      .join("\n\n");
  if (s.kind === "replace")
    return tr("原文\n","Original\n") + s.before + tr("\n\n修改为\n","\n\nChange to\n") + s.after;
  return (
    s.sheet +
    " · " +
    s.cell +
    tr("\n原值  ","\nOld value  ") +
    s.before +
    tr("\n新值  ","\nNew value  ") +
    (s.value === null
      ? tr("空","Empty")
      : typeof s.value === "object"
        ? "=" + s.value.formula
        : String(s.value))
  );
}
