import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {officePath} from "./reply-files";
import {freeWordInput,freeSheetInput,freePresentationInput,freeWordEncodedLimit} from "./free-office";
const ref=z.object({workspace:z.string().min(1).max(256),source:z.string().max(1024).refine(v=>officePath(v)===v&&/\.(docx|xlsx|pptx)$/.test(v))}).strict();
const revision=z.string().uuid(),hash=z.string().regex(/^[a-f0-9]{64}$/);
const encoded=z.string().min(4).max(freeWordEncodedLimit).refine(v=>v.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(v));
const payload=ref.extend({name:z.string().max(120),sha256:hash,data:encoded}).strict();
const put=payload.extend({expected:revision.nullable()}).strict();
export const draftInput=(input:unknown)=>{
 const v=payload.parse(input);
 return (v.source.endsWith(".docx")?freeWordInput:v.source.endsWith(".xlsx")?freeSheetInput:freePresentationInput).parse(v);
};
export const draftRecord=z.object({name:z.string().max(120),sha256:hash,data:encoded,revision,at:z.number().int().nonnegative(),draftSha256:hash}).strict();
export type DraftRecord=z.infer<typeof draftRecord>;
export const draftGetRpc=defineRpc({name:"folio.draft.get",input:ref,output:z.object({draft:draftRecord.nullable()})});
export const draftPutRpc=defineRpc({name:"folio.draft.put",input:put,output:z.object({revision,at:z.number().int().nonnegative()})});
export const draftDeleteRpc=defineRpc({name:"folio.draft.delete",input:ref.extend({expected:revision}).strict(),output:z.object({removed:z.boolean()})});
