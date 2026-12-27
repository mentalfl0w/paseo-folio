import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {readablePath} from "./work-read";
export const locateRpc=defineRpc({
 name:"folio.locate",
 input:z.object({workspace:z.string().min(1),path:readablePath,locations:z.array(z.string().max(90)).min(1).max(40)}),
 output:z.array(z.object({location:z.string(),text:z.string()}))
});
