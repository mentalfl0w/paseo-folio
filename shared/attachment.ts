import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";

export const sentKey="folio.attachments";
export const previewLimit=8*1024*1024;
export const sentFiles=z.array(z.object({
  id:z.string().regex(/^upload_[a-f0-9-]{36}$/),
  fileName:z.string().min(1).max(255).regex(/^[^/\\:\0]+$/).refine(s=>s!=="."&&s!==".."),
  size:z.number().int().positive().max(25*1024*1024)
})).max(8);
export type SentFile=z.infer<typeof sentFiles>[number];
export const readUpload=defineRpc({
 name:"folio.upload.preview",
 input:z.object({workspace:z.string().min(1),agent:z.string().min(1),seq:z.number().int().positive().optional(),id:z.string(),offset:z.number().int().min(0).max(previewLimit-1)}),
 output:z.instanceof(Uint8Array)
});

export const historyGroup=z.object({
 messageId:z.string().min(1),seq:z.number().int().positive(),
 files:z.array(sentFiles.element).min(1).max(64)
});
export type HistoryGroup=z.infer<typeof historyGroup>;
export const uploadHistory=defineRpc({
 name:"folio.upload.history",
 input:z.object({workspace:z.string().min(1),agent:z.string().min(1)}),
 output:z.array(historyGroup)
});
