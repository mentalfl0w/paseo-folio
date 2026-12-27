import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {readablePath} from "./work-read";
const output=z.object({version:z.string(),partial:z.boolean(),count:z.number(),sections:z.array(z.object({index:z.number(),title:z.string()})),excerpt:z.string().optional(),location:z.string().optional(),signature:z.string().optional()});
export type Sections=z.infer<typeof output>;
export const sectionsRpc=defineRpc({name:"folio.sections",input:z.object({workspace:z.string().min(1).max(256),path:readablePath,version:z.string().regex(/^[a-f0-9]{64}$/).optional(),section:z.number().int().min(0).max(9999).optional()}),output});
