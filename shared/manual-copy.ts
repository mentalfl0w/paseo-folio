import {z} from "zod";
import {officePath} from "./reply-files";
const path=z.string().max(1024).refine(v=>officePath(v)===v);
const sha=z.string().regex(/^[a-f0-9]{64}$/);
const base=z.object({path,source:path,sha256:sha,sourceSha256:sha,size:z.number().int().positive(),at:z.number().finite()});
export const manualCopy=z.union([
 base.extend({mode:z.enum(["free","review","values"])}).strict(),
 base.extend({mode:z.literal("merge"),basis:path,basisSha256:sha,accepted:z.number().int().min(0).max(12),total:z.number().int().min(1).max(60)}).strict().refine(v=>v.accepted<=v.total)
]).refine(v=>v.path!==v.source);
export const manualCopyKey=(path:string)=>"folio.copy."+encodeURIComponent(path);
export function manualRecords(metadata:Readonly<Record<string,unknown>>){
 return Object.entries(metadata).flatMap(([field,value])=>{
  if(!field.startsWith("folio.copy."))return [];
  const parsed=manualCopy.safeParse(value);
  return parsed.success&&manualCopyKey(parsed.data.path)===field?[{...parsed.data,field}]:[];
 });
}
