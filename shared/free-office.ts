import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {documentPath} from "./reply-files";
export const freeWordLimit=5*1024*1024;
export const freeWordEncodedLimit=4*Math.ceil(freeWordLimit/3);
const doc=z.string().max(1024).refine(v=>documentPath(v)===v&&v.endsWith(".docx"));
export const freeWordInput=z.object({
 workspace:z.string().min(1).max(256),
 source:doc,
 name:doc.refine(v=>!v.includes("/")&&v.length<=120),
 sha256:z.string().regex(/^[a-f0-9]{64}$/),
 data:z.string().min(4).max(freeWordEncodedLimit).refine(v=>v.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(v))
}).strict().refine(v=>v.source.toLowerCase()!==v.name.toLowerCase());
export const freeWordRpc=defineRpc({name:"folio.word.free-copy",input:freeWordInput,output:z.object({path:z.string(),size:z.number(),sha256:z.string(),collected:z.boolean().optional()})});
import {officePath} from "./reply-files";
const workbook=z.string().min(6).max(1024).refine(v=>officePath(v)===v&&v.endsWith(".xlsx"));
export const freeSheetInput=z.object({
 workspace:z.string().min(1).max(256),source:workbook,name:workbook.refine(v=>!v.includes("/")&&v.length<=120),
 sha256:z.string().regex(/^[a-f0-9]{64}$/),
 data:z.string().min(4).max(freeWordEncodedLimit).refine(v=>v.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(v))
}).strict().refine(v=>v.source.toLowerCase()!==v.name.toLowerCase());
export const freeSheetRpc=defineRpc({name:"folio.sheet.free-copy",input:freeSheetInput,output:z.object({path:z.string(),size:z.number(),sha256:z.string(),collected:z.boolean().optional()})});
const presentation=z.string().min(6).max(1024).refine(v=>officePath(v)===v&&v.endsWith(".pptx"));
export const freePresentationInput=z.object({
 workspace:z.string().min(1).max(256),source:presentation,name:presentation.refine(v=>!v.includes("/")&&v.length<=120),
 sha256:z.string().regex(/^[a-f0-9]{64}$/),
 data:z.string().min(4).max(freeWordEncodedLimit).refine(v=>v.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(v))
}).strict().refine(v=>v.source.toLowerCase()!==v.name.toLowerCase());
export const freePresentationRpc=defineRpc({name:"folio.presentation.free-copy",input:freePresentationInput,output:z.object({path:z.string(),size:z.number(),sha256:z.string(),collected:z.boolean().optional()})});
