import {expand,parseArguments} from "./expand";

export const templates=[
 {name:"folio-check",title:"核对资料",text:"请核对以下材料的事实与出处，逐项列出原文、位置和矛盾之处。无法确认的地方请标注待核。\n$ARGUMENTS"},
 {name:"folio-draft",title:"起草文稿",text:"请按以下要求起草完整文稿。只依据已提供或已核实的材料，缺失信息用“待补”标记。\n$ARGUMENTS"},
 {name:"folio-review",title:"审阅修改",text:"请逐项对照原文，说明修改理由，给出修改前后的文字。保留原稿，先不要写入文件。\n$ARGUMENTS"},
 {name:"folio-compare",title:"对照两份材料",text:"请对照《$1》和《$2》，列出共同事实、不同表述和各自出处。若没有提供原文，先向我确认。"}
] as const;
const enTemplates=[
 ["Check sources","Verify the facts and sources in the following material. List quotations, locations and discrepancies. Flag anything unverified.\n$ARGUMENTS"],
 ["Draft a document","Draft a complete document using only supplied or verified material. Mark missing details as TBD.\n$ARGUMENTS"],
 ["Review edits","Compare each edit with the original. Show the before and after text and explain why. Leave the files unchanged.\n$ARGUMENTS"],
 ["Compare documents","Compare “$1” and “$2”. List shared facts, differences in wording and sources. Ask for any missing originals first."]
] as const;
type Template={name:string;title:string;text:string};
export function localizedTemplates(en:boolean):readonly Template[]{
 return en?templates.map(({name},i)=>({name,title:enTemplates[i][0],text:enTemplates[i][1]})):templates;
}
export function templateText(item:Template,args:string,en=false){
 if(en&&item.name==="folio-compare"&&parseArguments(args).length<2)
   return args.trim()?"Ask me for the second document before comparing facts, wording and sources.\n"+args.trim():expand(item.name,item.text,"Document-A Document-B");
 if(item.name==="folio-compare"&&parseArguments(args).length<2)
   return args.trim()?"请将以下材料与另一份材料对照，列出共同事实、不同表述和各自出处。请先确认另一份材料。\n"+args.trim():expand(item.name,item.text,"材料一 材料二");
 return expand(item.name,item.text,args);
}
export type Entry={name:string;kind?:string;description?:string;argumentHint?:string};
// Adapted from gpambrozio/skills server/resolve/reported.ts (MIT, notices/chat-extensions).
// Keep different kinds distinct and leave unknown types unclassified.
export function choices(commands:readonly Entry[]){
 const seen=new Set<string>();
 return commands.flatMap(c=>{
  const name=c.name.replace(/^\//,"");
  const key=JSON.stringify([name,c.kind]);
  if(!/^[\p{L}\p{N}_.:-][\p{L}\p{N}_.:/-]{0,99}$/u.test(name)||seen.has(key))return [];
  seen.add(key);
  return [{...c,name}];
 }).sort((a,b)=>Number(b.kind==="skill")-Number(a.kind==="skill")||a.name.localeCompare(b.name));
}
export function commandDraft(name:string,argument:string,draft:string){
 const parts=[argument.trim(),draft].filter(Boolean);
 return "/"+name+(parts.length?" "+parts.join("\n\n"):" ");
}
export function appendDraft(draft:string,text:string){return draft?draft+"\n\n"+text:text}
