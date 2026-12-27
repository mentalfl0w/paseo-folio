import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
const listing=z.object({paths:z.array(z.string()),partial:z.boolean(),moves:z.record(z.string(),z.string()),ids:z.record(z.string(),z.string())});
export type Listing=z.infer<typeof listing>;
export const catalogRpc=defineRpc({
 name:"folio.catalog",
 input:z.object({workspace:z.string().min(1).max(256)}),
 output:listing
});
