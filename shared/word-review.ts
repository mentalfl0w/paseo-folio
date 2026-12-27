import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {documentPath} from "./reply-files";
const text=z.string().min(1).max(1500).refine(v=>!!v.trim()&&!/[\x00-\x1f\uFFFE\uFFFF]/.test(v)&&Array.from(v).every(c=>c.length!==1||!/[\uD800-\uDFFF]/.test(c)));
export const wordEdit=z.object({before:text,after:text}).strict().refine(e=>e.before!==e.after);
export type WordEdit=z.infer<typeof wordEdit>;
const doc=z.string().max(1024).refine(v=>documentPath(v)===v&&v.endsWith(".docx"));
export const wordAnchor=z.object({paragraph:z.string().max(50000),start:z.number().int().nonnegative(),cell:z.number().int().nonnegative().optional(),cells:z.number().int().positive().optional()}).strict();
export type WordAnchor=z.infer<typeof wordAnchor>;
export const wordCopyInput=z.object({workspace:z.string().min(1).max(256),source:doc,track:z.boolean().optional(),anchor:wordAnchor.optional(),base:z.boolean().optional(),name:doc.refine(v=>!v.includes("/")&&v.length<=120),sha256:z.string().regex(/^[a-f0-9]{64}$/),edits:z.array(wordEdit).min(1).max(12)}).strict().refine(v=>v.source!==v.name&&new Set(v.edits.map(e=>e.before)).size===v.edits.length);
export const wordCopyRpc=defineRpc({name:"folio.word.copy",input:wordCopyInput,output:z.object({path:z.string(),size:z.number(),sha256:z.string(),collected:z.boolean().optional()})});

const nativeEntry=z.object({author:z.string(),date:z.string(),kind:z.string(),before:z.string(),after:z.string(),editable:z.boolean()});
export type NativeEntry=z.infer<typeof nativeEntry>;
const base=z.object({workspace:z.string().min(1).max(256),source:doc,sha256:z.string().regex(/^[a-f0-9]{64}$/)});
export const nativeList=defineRpc({name:"folio.word.history",input:base,output:z.array(nativeEntry)});
export const nativeSave=defineRpc({name:"folio.word.resolve",input:base.extend({
 name:doc.refine(v=>!v.includes("/")&&v.length<=120),choices:z.array(z.boolean().nullable()).min(1).max(1000)
}).refine(v=>v.source!==v.name),output:z.object({path:z.string(),sha256:z.string(),collected:z.boolean()})});
