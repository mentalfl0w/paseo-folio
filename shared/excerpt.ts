import {defineRpc,PluginAttachmentSearchPayloadSchema} from "@getpaseo/plugin";
import {z} from "zod";
export const sourceId="excerpt";
export const excerptRpc=defineRpc({name:"folio.excerpt",input:z.object({query:z.string()}),output:PluginAttachmentSearchPayloadSchema});
export function excerpt(raw:string,id:string,url:string,en=false){
  const body=raw.trim().replace(/\r\n?/g,"\n");
  if(!body)return;
  const letters=Array.from(body.replace(/\s+/g," "));
  return {id,identifier:en?"Excerpt":"摘录",title:letters.slice(0,36).join("")+(letters.length>36?"…":""),
    url,resourceType:"excerpt",text:(en?"Quoted text (reference only)\n":"引用原文（仅供参考）\n")+body.split("\n").map(line=>"> "+line).join("\n")};
}
