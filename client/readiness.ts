import {tr} from "./lang";
import type { usePaseo } from "@getpaseo/plugin/client";
type PaseoProviderSnapshotResult = Awaited<ReturnType<ReturnType<typeof usePaseo>["providers"]["waitForReady"]>>;
export type Provider = PaseoProviderSnapshotResult["entries"][number];
export function available(p: Provider) {
  return p.enabled !== false && p.status === "ready";
}
export function models(p: Provider) {
  return [
    ...new Map(
      (p.models ?? [])
        .filter((m) => m.isSelectable !== false)
        .map((m) => [m.id, m]),
    ).values(),
  ];
}
export function state(p: Provider) {
  if (p.enabled === false) return tr("未启用","Off");
  if (!available(p))
    return p.status === "loading"
      ? tr("检测中","Checking")
      : p.status === "error"
        ? tr("检测失败","Check failed")
        : tr("不可用","Unavailable");
  return models(p).length ? tr("可选择","Available") : tr("待选模型","Choose model");
}
const seen = new Set<string>();
const key = (host: string) => "folio.setup.v1." + host;
export function first(host: string) {
  if (seen.has(host)) return false;
  try {
    return localStorage.getItem(key(host)) !== "done";
  } catch {
    return true;
  }
}
export function finish(host: string) {
  seen.add(host);
  try {
    localStorage.setItem(key(host), "done");
  } catch {}
}
