import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
export const querySchema = z.string().trim().min(1).max(100);
const fragment=z.object({location:z.string(),excerpt:z.string(),signature:z.string().optional()});
const result = z.object({
  hits: z.array(
    fragment.extend({path:z.string(),segments:z.array(fragment).max(11).optional()}),
  ),
  checked: z.number(),
  skipped: z.number(),
  partial: z.boolean(),
});
export type Result = z.infer<typeof result>;
export type Hit = Result["hits"][number];
export const searchRpc = defineRpc({
  name: "folio.search",
  input: z.object({
    workspace: z.string().min(1).max(256),
    query: querySchema,
  }),
  output: result,
});
