import {defineRpc} from "@getpaseo/plugin";
import {choice} from "./model-check";
import {z} from "zod";
import type {Change} from "./version-diff";

export const fragment=z.string().trim().min(1).max(900).regex(/^[^\x00-\x1f\ufffe\uffff]+$/);
export const replacements=z.record(z.string().regex(/^(?:[0-9]|[1-5][0-9])$/),fragment);
export const rewriteRpc=defineRpc({name:"folio.review.rewrite",input:z.object({
 choice,original:fragment,suggestion:fragment,instruction:z.string().trim().min(1).max(400)
}),output:z.object({text:fragment})});

// Slide comparisons contain multiple lines. Only the one changed line leaves the viewer.
export function target(path:string,change:Change){
 const {before,after}=change;
 if(!before||!after)return;
 const a=before.text.split("\n"),b=after.text.split("\n");
 if(a.length!==b.length)return;
 const ids=b.flatMap((s,i)=>s!==a[i]?[i]:[]);
 if(ids.length!==1)return;
 const i=ids[0],original=a[i],suggestion=b[i];
 if(!fragment.safeParse(original).success||!fragment.safeParse(suggestion).success)return;
 if(path.endsWith(".xlsx")&&[original,suggestion].some(s=>/^(?:=|true$|false$)/i.test(s)||Number.isFinite(Number(s))))return;
 return {original,suggestion,line:i};
}
export function replaceFragment(path:string,change:Change,text:string):Change{
 const t=target(path,change);
 if(!t||!change.after||text===t.original||text===t.suggestion||path.endsWith(".xlsx")&&/^[=+@-]/.test(text))throw Error("请提供新的普通文本");
 const lines=change.after.text.split("\n");
 lines[t.line]=fragment.parse(text);
 return {...change,after:{...change.after,text:lines.join("\n")}};
}
