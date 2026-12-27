import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {documentPath} from "./reply-files";
const text=z.string().min(1).max(1500).refine(v=>!!v.trim()&&!/[\x00-\x1f\uFFFE\uFFFF]/.test(v)&&Array.from(v).every(c=>c.length!==1||!/[\uD800-\uDFFF]/.test(c)));
export const wordEdit=z.object({before:text,after:text}).strict().refine(e=>e.before!==e.after);
export type WordEdit=z.infer<typeof wordEdit>;
const doc=z.string().max(1024).refine(v=>documentPath(v)===v&&v.endsWith(".docx"));
export const wordCopyInput=z.object({workspace:z.string().min(1).max(256),source:doc,name:doc.refine(v=>!v.includes("/")&&v.length<=120),sha256:z.string().regex(/^[a-f0-9]{64}$/),edits:z.array(wordEdit).min(1).max(12)}).strict().refine(v=>v.source!==v.name&&new Set(v.edits.map(e=>e.before)).size===v.edits.length);
export const wordCopyRpc=defineRpc({name:"folio.word.copy",input:wordCopyInput,output:z.object({path:z.string(),size:z.number(),sha256:z.string(),collected:z.boolean().optional()})});
