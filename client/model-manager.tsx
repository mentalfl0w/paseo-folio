import {modelLabel} from "./discovery";
import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import { palette } from "./visual";
import React, {
  useState,
  useEffect,
  useSyncExternalStore,
  useRef,
} from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import {
  useRpc,
  usePaseo,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
import { models, available, type Provider } from "./readiness";
import {
  getDefault,
  setDefault,
  subscribeDefaults,
  validDefault,
  type ModelChoice,
} from "./model-preference";
import {
  checkStartRpc,
  checkStateRpc,
  classify,
  type CheckResult,
  type Reason,
} from "../shared/model-check";
type Props = Pick<PluginScreenProps, "theme" | "host"> & { provider: Provider };
export const advice=():Record<Reason,string>=>({
  auth: tr("检查助手登录状态及 API 密钥配置，再重新测试。","Check agent sign-in and API key settings before retrying."),
  quota: tr("检查模型额度、账户余额和频率限制。","Check quota, balance and rate limits."),
  network: tr("检查主机网络、代理及服务地址。","Check host network, proxy and service URL."),
  missing: tr("检查 Paseo 主机设置及助手的安装或启动命令。","Check Paseo host settings, installation and launch command."),
  model: tr("重新检测模型目录，确认模型仍然可选。","Refresh the model list to check availability."),
  permission: tr("测试没有批准工具操作，需检查助手的运行模式。","No tools approved during testing. Check agent mode."),
  timeout: tr("主机或模型响应超时，请检查服务后再试。","Host or model timed out. Check service and retry."),
  other: tr("检查助手的运行配置及 Paseo 原生诊断。","Check agent settings and Paseo diagnostics."),
});
export function useDefaultModel(host: string) {
  return useSyncExternalStore(subscribeDefaults, () => getDefault(host));
}
export function DefaultSummary({
  theme,
  host,
  providers,
  loading,
}: {
  theme: Props["theme"];
  host: Props["host"];
  providers: Provider[];
  loading: boolean;
}) {
  const pref = useDefaultModel(host.id),
    c = theme.colors, v=palette(c);
  const p = providers.find((p) => p.provider === pref?.provider),
    m = p && models(p).find((m) => m.id === pref?.model);
  return (
    <View
      style={{
        padding: 12,
        borderRadius: 9,
        backgroundColor: v.tint,
        gap: 5,
      }}
    >
      <Text style={{ fontSize:uiSize(theme,13), color: c.foregroundMuted }}>
        {tr("常用助手","Preferred agent")}</Text>
      <Text style={{ fontWeight: "600", color: c.foreground, fontSize:uiSize(theme,15) }}>
        {pref
          ? (p?.label || pref.provider) + " · " + modelLabel(pref.provider,m??{id:pref.model})
          : tr("尚未设置","Not set")}
      </Text>
      <Text style={{ color: c.foregroundMuted, fontSize:uiSize(theme,12), lineHeight:leading(theme,18) }}>
        {pref
          ? loading
            ? tr("正在核对模型目录","Checking available models")
            : validDefault(pref, providers)
              ? tr("新任务会使用这个助手，可在首页切换。","Used for new tasks. Switch on the home screen.")
              : tr("当前目录不可用，请重新选择；不会自动切换其他模型。","Unavailable. Choose again. Models never switch automatically.")
          : tr("从下方选择一个助手。","Choose an agent below.")}{" "}
      </Text>
      {pref && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setDefault(host.id, null)}
          style={{minHeight:44,justifyContent:"center",alignSelf:"flex-start"}}
        >
          <Text
            style={{ color: c.foreground, fontSize:uiSize(theme,13), paddingVertical: 5 }}
          >
            {tr("清除默认设置","Clear default")}</Text>
        </Pressable>
      )}
    </View>
  );
}
export function ModelManager({ theme, host, provider: p }: Props) {
  const c = theme.colors,
    api = usePaseo(),
    start = useRpc(checkStartRpc),
    status = useRpc(checkStateRpc),
    pref = useDefaultModel(host.id);
  const list = models(p);
  const [model, choose] = useState(
      pref?.provider === p.provider
        ? pref.model
        : (list.find((m) => m.isDefault)?.id ?? list[0]?.id ?? ""),
    ),
    [result, show] = useState<CheckResult | null>(null),
    [busy, setBusy] = useState(false),
    [active, setActive] = useState(false),
    [notice, say] = useState(""),
    [diag, setDiag] = useState(""),
    [diagnosing, checking] = useState(false);
  const lock = useRef(false),
    live = useRef(true);
  const muted = { fontSize:uiSize(theme,12), color: c.foregroundMuted, lineHeight:leading(theme,18) };
  const valid = available(p) && list.some((m) => m.id === model);
  useEffect(() => {
    live.current = true;
    let disposed = false;
    show(null);
    let working = false;
    async function poll() {
      if (working) return;
      working = true;
      try {
        const r = await status({ provider: p.provider, model: model || "-" });
        if (!disposed) {
          show(r.result);
          setActive(r.busy);
        }
      } catch {
      } finally {
        working = false;
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), 1200);
    return () => {
      disposed = true;
      live.current = false;
      clearInterval(timer);
    };
  }, [status, p.provider, model]);
  const relevant =
    result?.choice.provider === p.provider && result.choice.model === model;
  const btn = (
    label: string,
    action: () => void,
    disabled = false,
    primary = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      disabled={disabled}
      style={{
        padding: 9,
        minHeight:44,justifyContent:"center",
        borderRadius: 8,
        backgroundColor: primary ? c.foreground : c.surface1,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text style={{ color: primary ? c.surface0 : c.foreground, fontSize:uiSize(theme,13) }}>
        {label}
      </Text>
    </Pressable>
  );
  async function test() {
    if (lock.current || !valid || active) return;
    lock.current = true;
    setBusy(true);
    say("");
    try {
      const r = await start({ provider: p.provider, model });
      if (live.current) {
        setActive(r.status === "running");
        if (r.choice.provider !== p.provider || r.choice.model !== model)
          say(tr("已有其他模型正在测试，请等待完成。","Wait for the other test to finish."));
        else show(r);
      }
    } catch {
      if (live.current) say(tr("未能确认测试已开始，请稍后查看结果。","Test start unconfirmed. Check results later."));
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }
  async function diagnose() {
    checking(true);
    setDiag("");
    try {
      const r = await api.providers.diagnostic(p.provider);
      const lines = r.diagnostic
        .split("\n")
        .filter((x) => /^\s*(Error|Status):/i.test(x));
      const reason = classify(lines.join("\n"));
      if (live.current)
        setDiag(
          reason !== "other"
            ? tr("诊断提示 · ","Diagnostics · ") + advice()[reason]
            : /^\s*Status:.*ready/im.test(r.diagnostic)
              ? tr("主机目录报告就绪。仍需测试实际响应。","Host reports ready. Test an actual response.")
              : tr("诊断已完成。请在 Paseo 的助手设置中查看详细诊断及安装、登录配置。","See Paseo agent settings for diagnostics, installation and sign-in."),
        );
    } catch {
      if (live.current) setDiag(tr("无法读取诊断。请检查主机连接。","Check your host connection."));
    } finally {
      if (live.current) checking(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      {available(p) && list.length > 0 && (
        <>
          <Text style={{ ...muted, fontWeight: "600" }}>{tr("选择模型","Choose model")}</Text>
          <ScrollView
            nestedScrollEnabled
            style={{ maxHeight: 180 }}
            contentContainerStyle={{ gap: 4 }}
          >
            {list.map((m) => (
              <Pressable
                key={m.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: m.id === model }}
                onPress={() => {
                  choose(m.id);
                  say("");
                }}
                disabled={busy}
                style={{
                  padding: 9,
        minHeight:44,justifyContent:"center",
                  borderRadius: 7,
                  backgroundColor: m.id === model ? c.surface1 : "transparent",
                }}
              >
                <Text style={{ color: c.foreground, fontSize:uiSize(theme,14) }}>
                  {m.id === model ? "✓  " : "　 "}
                  {modelLabel(p.provider,m)}
                  {pref?.provider === p.provider && pref.model === m.id
                    ? tr("  · 默认","  · Default")
                    : ""}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {btn(
              pref?.provider === p.provider && pref.model === model
                ? tr("已设为默认","Default selected")
                : tr("设为默认模型","Set as default model"),
              () => {
                const saved = setDefault(host.id, {
                  provider: p.provider,
                  model,
                });
                say(
                  saved
                    ? tr("默认模型已保存。","Default saved.")
                    : tr("已在本次会话设置，浏览器无法持久化。","Session only. Browser storage unavailable."),
                );
              },
              !valid || (pref?.provider === p.provider && pref.model === model),
              true,
            )}
            {btn(
              active ? tr("测试进行中…","Testing…") : tr("测试模型连接","Test model connection"),
              () => void test(),
              !valid || busy || active,
            )}
          </View>
          <Text style={muted}>
            {tr("仅在点击测试时发送固定短消息，不附加工作区资料。云端模型可能产生少量费用。","Sends a short test message only when clicked. No workspace files included. Cloud usage may incur charges.")}</Text>
        </>
      )}
      {relevant && result && (
        <View
          style={{
            gap: 5,
            padding: 10,
            borderRadius: 8,
            backgroundColor: c.surface1,
          }}
        >
          <Text
            accessibilityLiveRegion="polite"
            style={{
              color:
                result.status === "ok" || result.status === "unexpected"
                  ? "#238464"
                  : result.status === "failed"
                    ? "#b66a42"
                    : c.foreground,
              fontWeight: "600",
            }}
          >
            {result.status === "running"
              ? tr("正在实际调用模型…","Contacting model…")
              : result.status === "ok"
                ? tr("模型已响应 · 连接正常","Connected · Model responded")
                : result.status === "unexpected"
                  ? tr("模型已响应 · 回复格式不同","Connected · Unexpected response format")
                  : tr("模型连接未通过","Connection failed")}
            {result.ms !== undefined
              ? " · " + (result.ms / 1000).toFixed(1) + tr(" 秒"," s")
              : ""}
          </Text>
          {result.reason && <Text style={muted}>{advice()[result.reason]}</Text>}
          {result.finishedAt && (
            <Text style={muted}>
              {tr("最近检测","Last check")}{new Date(result.finishedAt).toLocaleTimeString()}
            </Text>
          )}
          {result.cleanup === "incomplete" && (
            <Text style={muted}>
              {tr("测试环境未完全清理，请检查主机上的后台会话。","Cleanup incomplete. Check background sessions on the host.")}</Text>
          )}
        </View>
      )}
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={muted}>
          {notice}
        </Text>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {btn(
          diagnosing ? tr("诊断中…","Diagnosing…") : tr("主机诊断","Host diagnostics"),
          () => void diagnose(),
          diagnosing,
        )}
      </View>
      {!!diag && <Text style={muted}>{diag}</Text>}
    </View>
  );
}
