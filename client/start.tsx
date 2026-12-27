import {tr} from "./lang";
import {uiSize} from "./visual";
import React, { useState } from "react";
import { View, Text, Pressable } from "react-native";
import {
  useNewWorkspace,
  type PluginNewWorkspaceItemProps,
} from "@getpaseo/plugin/client";

export function FolderChoice({ theme }: PluginNewWorkspaceItemProps) {
  const ws = useNewWorkspace();
  const mark = ws.metadata["paseo-folio"] as
    { enabled?: boolean; version?: number } | undefined;
  const [error, fail] = useState(false);
  const [busy, setBusy] = useState(false);
  if (mark != null && mark.version !== 1) return null;
  if (!ws.project)
    return (
      <Text style={{ color: theme.colors.foregroundMuted, fontSize:uiSize(theme,12) }}>
        {tr("在项目菜单中选择文件夹","Choose a folder in the project menu")}</Text>
    );
  const checked = !!mark?.enabled;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      disabled={busy}
      onPress={async () => {
        setBusy(true);
        fail(false);
        try {
          await ws.setMetadata({
            "paseo-folio": { version: 1, enabled: !checked },
          });
        } catch {
          fail(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Text
        style={{
          color: theme.colors.foregroundMuted,
          fontSize:uiSize(theme,13),
          paddingVertical: 5,
        }}
      >
        {error
          ? tr("收藏失败，点击重试","Favorite failed. Retry.")
          : checked
            ? tr("✓ 已加入办公收藏","✓ In office favorites")
            : tr("＋ 加入办公收藏","＋ Add to office favorites")}
      </Text>
    </Pressable>
  );
}
