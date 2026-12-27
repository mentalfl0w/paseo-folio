import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
export const checkPrompt =
  "Connection test. Reply with exactly FOLIO_OK. Do not use tools or read or write files.";
export const reasons = [
  "auth",
  "quota",
  "network",
  "missing",
  "model",
  "permission",
  "timeout",
  "other",
] as const;
export type Reason = (typeof reasons)[number];
export function classify(error: unknown): Reason {
  const s = String(error ?? "").toLowerCase();
  if (
    /\b401\b|\b403\b|unauthori[sz]ed|invalid[_ -]?api[_ -]?key|not logged in|authentication|credentials|login required|not authenticated|log in required/.test(
      s,
    )
  )
    return "auth";
  if (
    /\b429\b|rate.limit|quota|credits|insufficient balance|billing|capacity/.test(
      s,
    )
  )
    return "quota";
  if (
    /model.{0,40}(not found|unsupported|unavailable|does not exist)|model_not_found/.test(
      s,
    )
  )
    return "model";
  if (
    /enoent|command not found|executable not found|not installed|not configured|spawn.{0,80}not found/.test(
      s,
    )
  )
    return "missing";
  if (/timed?\s*out|timeout/.test(s)) return "timeout";
  if (
    /econn|enotfound|network|connection refused|connection reset|tls|certificate/.test(
      s,
    )
  )
    return "network";
  if (/permission|approval/.test(s)) return "permission";
  return "other";
}
export const choice = z.object({
  provider: z
    .string()
    .min(1)
    .max(128)
    .refine((x) => !x.includes("/")),
  model: z.string().min(1).max(500),
});
const result = z.object({
  id: z.string(),
  choice,
  status: z.enum(["running", "ok", "unexpected", "failed"]),
  reason: z.enum(reasons).optional(),
  ms: z.number().optional(),
  cleanup: z.enum(["done", "incomplete"]).optional(),
  finishedAt: z.number().optional(),
});
export type CheckResult = z.infer<typeof result>;
export const checkStartRpc = defineRpc({
  name: "folio.model.check.start",
  input: choice,
  output: result,
});
export const checkStateRpc = defineRpc({
  name: "folio.model.check.state",
  input: choice,
  output: z.object({ result: result.nullable(), busy: z.boolean() }),
});
