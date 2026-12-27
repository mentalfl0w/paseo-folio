import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {officePath} from "./reply-files";
const value=z.union([z.string().max(1024).refine(s=>!s.startsWith("=")&&!/[\x00-\x1f\uFFFE\uFFFF]/.test(s)),z.number().finite().min(-1e15).max(1e15),z.boolean(),z.null()]);
export const sheetValueEdit=z.object({sheet:z.string().min(1).max(31),cell:z.string().regex(/^[A-Z]{1,3}[1-9][0-9]{0,6}$/),before:z.string().max(1024),value}).strict();
export type SheetValueEdit=z.infer<typeof sheetValueEdit>;
const workbookName=z.string().min(6).max(1024).refine(p=>officePath(p)===p&&p.endsWith(".xlsx"));
export const sheetCopyInput=z.object({
 workspace:z.string().min(1).max(256),source:workbookName,name:workbookName.refine(p=>p.length<=120&&!p.includes("/")),
 sha256:z.string().regex(/^[a-f0-9]{64}$/),
 edits:z.array(sheetValueEdit).min(1).max(20),
}).strict().refine(v=>v.source!==v.name&&new Set(v.edits.map(e=>e.sheet)).size===1&&new Set(v.edits.map(e=>e.cell)).size===v.edits.length);
export const sheetCopyRpc=defineRpc({name:"folio.sheet.copy",input:sheetCopyInput,output:z.object({path:z.string(),size:z.number(),sha256:z.string(),collected:z.boolean().optional()})});
