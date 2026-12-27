import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
const target = z.object({
  workspace: z.string().min(1).max(256),
  path: z.string().min(1).max(1024),
});
const item = z.object({
  id: z.string(),
  time: z.number(),
  size: z.number(),
    stamp: z.string().optional(),
  turn: z.string().optional(),
  agent: z.string().optional(),
});
export type Item = z.infer<typeof item>;
export const historyRpc = defineRpc({
  name: "folio.history",
  input: target.extend({
    save: z.boolean(),
    mode: z.enum(["pause", "resume"]).optional(),
  }),
  output: z.object({ rows: z.array(item), paused: z.boolean() }),
});
export const copyRpc = defineRpc({
  name: "folio.copy",
  input: target.extend({ id: z.string().max(100) }),
  output: z.instanceof(Uint8Array),
});
export const inspectRpc = defineRpc({
  name: "folio.inspect",
  input: target,
  output: z.object({
    status: z.enum(["ready", "missing", "blocked", "large"]),
    size: z.number(),
    stamp: z.string().optional(),
  }),
});
export const currentRpc = defineRpc({
  name: "folio.current",
  input: target,
  output: z.instanceof(Uint8Array),
});
