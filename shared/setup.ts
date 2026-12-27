import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
export const tools = ["codex", "opencode", "omp"] as const;
export const runtimeRpc = defineRpc({
  name: "folio.runtime",
  input: z.object({}),
  output: z.array(z.enum(tools)),
});
