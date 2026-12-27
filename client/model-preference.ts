import type { Provider } from "./readiness";
import { available, models } from "./readiness";
export type ModelChoice = { provider: string; model: string };
const values = new Map<string, ModelChoice | null>(),
  listeners = new Set<() => void>();
const key = (host: string) => "folio.default-model.v1." + host;
export function getDefault(host: string): ModelChoice | null {
  if (values.has(host)) return values.get(host)!;
  let v: ModelChoice | null = null;
  try {
    const raw = JSON.parse(localStorage.getItem(key(host)) || "null");
    if (
      raw &&
      typeof raw.provider === "string" &&
      typeof raw.model === "string" &&
      raw.provider.length &&
      raw.model.length
    )
      v = { provider: raw.provider, model: raw.model };
  } catch {}
  values.set(host, v);
  return v;
}
export function setDefault(host: string, value: ModelChoice | null) {
  values.set(host, value);
  let saved = false;
  try {
    if (value) localStorage.setItem(key(host), JSON.stringify(value));
    else localStorage.removeItem(key(host));
    saved = true;
  } catch {}
  listeners.forEach((fn) => fn());
  return saved;
}
export function subscribeDefaults(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function validDefault(value: ModelChoice | null, providers: Provider[]) {
  return (
    !!value &&
    providers.some(
      (p) =>
        p.provider === value.provider &&
        available(p) &&
        models(p).some((m) => m.id === value.model),
    )
  );
}
