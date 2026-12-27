import {tr} from "./lang";
import {uiSize} from "./visual";
import React, { useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import {
  useAgent,
  usePaseo,
  useAgents,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
import { stage } from "./tasks";
type Props = Pick<PluginScreenProps, "theme" | "host" | "navigation"> & {
  id: string;
  references: string;
};
export function ComposeTask({
  id,
  theme,
  host,
  navigation,
  references,
}: Props) {
  const agents = useAgents({
    where: (a) =>
      a.hostId === host.id &&
      a.workspaceId === id &&
      !a.background &&
      a.status !== "closed",
    orderBy: ["lastActivityAt", "desc"],
  });
  const [text, type] = useState(""),
    [target, choose] = useState(""),
    [skill, setSkill] = useState(""),
    [skills, list] = useState<string[]>([]),
    [notice, say] = useState("");
  const c = theme.colors;
  const agent = agents.find((a) => a.id === target);
  const active =
    agent ?? (!target && agents.length === 1 ? agents[0] : undefined);
  const api = usePaseo();
  React.useEffect(() => {
    let live = true;
    setSkill("");
    list([]);
    say("");
    if (active)
      api.agents
        .ref(active.id)
        .commands()
        .then((r) => {
          if (live && r.agentId === active.id && !r.error)
            list(
              r.commands
                .filter((x) => x.kind === "skill" && /^[\w.:/-]+$/.test(x.name))
                .map((x) => x.name),
            );
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [active?.id]);
  return (
    <View style={{ gap: 10 }}>
      <TextInput
        multiline
        accessibilityLabel={tr("任务说明","Task instructions")}
        placeholder={tr("希望助手如何处理所选资料？","What should the agent do with these files?")}
        placeholderTextColor={c.foregroundMuted}
        value={text}
        onChangeText={type}
        maxLength={4000}
        style={{
          padding: 12,
          minHeight: 70,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 10,
          color: c.foreground,
          fontSize:uiSize(theme,15),
        }}
      />
      <Text style={{ color: c.foregroundMuted, fontSize:uiSize(theme,13) }}>
        {agents.length
          ? tr("选择对话，在输入框确认后发送","Choose a chat, then review and send.")
          : tr("请先在此工作区新建对话，或使用「引用所选」。","Start a chat here or quote the selection.")}
      </Text>
      {agents.map((a) => (
        <Pressable
          key={a.id}
          accessibilityRole="button"
          onPress={() => choose(a.id)}
          style={{
            padding: 9,
            borderRadius: 8,
            backgroundColor: active?.id === a.id ? c.surface2 : "transparent",
          }}
        >
          <Text style={{ color: c.foreground }}>
            {active?.id === a.id ? "✓  " : ""}
            <AgentLabel id={a.id} />
          </Text>
        </Pressable>
      ))}
      {!!skills.length && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {["", ...skills].map((v) => (
            <Pressable
              key={v}
              accessibilityRole="button"
              onPress={() => setSkill(v)}
            >
              <Text style={{ color: c.foreground, padding: 6 }}>
                {skill === v ? "✓ " : ""}
                {v || tr("默认处理","Default")}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {active && (
        <Pressable
          accessibilityRole="button"
          disabled={!text.trim()}
          style={{
            alignSelf: "flex-start",
            padding: 11,
            borderRadius: 9,
            backgroundColor: c.foreground,
            opacity: text.trim() ? 1 : 0.45,
          }}
          onPress={() => {
            stage(host.id, id, {
              target: active.id,
              name: tr("办公任务","Task prompt"),
              text:
                (skill ? tr("请使用技能 ","Use the skill ") + skill + tr(" 处理以下任务：\n"," for this task:\n") : "") +
                text.trim() +
                "\n\n" +
                references,
            });
            say(tr("已准备好，请在所选对话中点击「插入任务」。","Ready. Click Insert task in the selected chat."));
            navigation?.openAgent({ agentId: active.id, serverId: host.id });
          }}
        >
          <Text style={{ color: c.surface0 }}>{tr("前往对话","Go to chat")}</Text>
        </Pressable>
      )}
      {!!notice && <Text style={{ color: c.foregroundMuted }}>{notice}</Text>}
    </View>
  );
}

function AgentLabel({ id }: { id: string }) {
  const a = useAgent(id);
  return (
    <Text>
      {a?.title || tr("对话","Chats")} · {a?.provider || id}
    </Text>
  );
}
