import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { readablePath } from "./work-read";

export const fileVersion = z.object({path:readablePath,version:z.string().regex(/^[a-f0-9]{64}$/)});
const block=z.object({location:z.string(),text:z.string()});
export const change=z.object({
  context:z.object({start:z.number().int().nonnegative(),leading:z.string(),trailing:z.string()}).optional(),
  insertAt:z.number().int().nonnegative().optional(),before:block.nullable(),after:block.nullable()});
export type Change=z.infer<typeof change>;
export const versionDiffRpc=defineRpc({
  name:"folio.version.diff",
  input:z.object({workspace:z.string().min(1).max(256),before:fileVersion,after:fileVersion}),
  output:z.object({changes:z.array(change),partial:z.boolean(),identical:z.boolean()})
});
