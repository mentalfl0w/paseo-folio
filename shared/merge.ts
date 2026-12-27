import {replacements} from "./rewrite";
import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {fileVersion,type Change} from "./version-diff";
import {officePath} from "./reply-files";

export const mergeInput=z.object({
 workspace:z.string().min(1).max(256),
 before:fileVersion,after:fileVersion,
 name:z.string().min(6).max(120).refine(s=>officePath(s)===s&&!s.includes("/")),
 rewrites:replacements.optional(),
 decisions:z.array(z.boolean()).min(1).max(60)
}).strict().refine(({before,after,name})=>{
 const ext=/\.(docx|xlsx|pptx)$/.exec(name)?.[0];
 return !!ext&&before.path.endsWith(ext)&&after.path.endsWith(ext)&&new Set([before.path,after.path,name]).size===3;
});
export type MergeInput=z.infer<typeof mergeInput>;
export const previewRpc=defineRpc({name:"folio.review.preview",input:mergeInput,output:z.object({data:z.string().max(7000000)})});
export const mergeRpc=defineRpc({name:"folio.version.merge",input:mergeInput,output:z.object({
 path:z.string(),sha256:z.string(),collected:z.boolean()
})});
export function mergeLimit(path:string){return path.endsWith(".docx")?60:12}
export function supported(path:string,{before,after}:Change){
 if(path.endsWith(".docx"))return [before,after].every(b=>!b||/^正文 \d+( · 标题)?$/.test(b.location));
 if(!before||!after||before.location!==after.location)return false;
 if(path.endsWith(".xlsx"))return / · [A-Z]+\d+$/.test(before.location)&&![before,after].some(b=>b.text.startsWith("="));
 if(path.endsWith(".pptx")){
   const a=before.text.split("\n"),b=after.text.split("\n");
   return /^幻灯片 \d+$/.test(before.location)&&a.length===b.length&&a.filter((t,i)=>t!==b[i]).length===1;
 }
 return false;
}
