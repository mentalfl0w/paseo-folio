import { z } from "zod";
import { officePath } from "./reply-files";
export const readablePath = z.string().max(512).refine(
  p => officePath(p) === p && /\.(docx|xlsx|pptx|pdf|csv|txt|md)$/i.test(p),
  "不支持此文件路径"
);
export const readSpec = z.object({
  path: readablePath,
  offset: z.number().int().min(0).max(100000).default(0),
  limit: z.number().int().min(1).max(40).default(20),
  version: z.string().regex(/^[a-f0-9]{64}$/).optional()
}).strict().refine(x => x.offset === 0 || !!x.version, "继续读取需要 version");
export type ReadSpec = z.output<typeof readSpec>;
export type DocumentPage = {
  items: {location:string; text:string}[];
  nextOffset: number|null;
  partial: boolean;
};
