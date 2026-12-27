import type {PluginServerContext} from "@getpaseo/plugin/server";
import {sectionsRpc} from "../shared/sections";
import {signature} from "../shared/anchor";
import {readDocument} from "./work-read";
import type {DocumentPage} from "../shared/work-read";
// Split by structural heading, page or slide. Fall back to bounded blocks.
export function divide(items:DocumentPage["items"],path:string,section?:number){
 const heading=(text:string,location:string)=>/\.docx$/i.test(path)?location.endsWith(" · 标题"):
  /\.md$/i.test(path)?/^#{1,6}\s/.test(text):/\.xlsx$/i.test(path)?location==="工作表":
  /\.(pdf|pptx)$/i.test(path)&&!location.includes(" · ");
 const sections:{title:string;index:number}[]=[];
 items.forEach(({text,location},i)=>{
  if(!i||heading(text,location)||i-sections[sections.length-1].index>=100)
   sections.push({index:i,title:(/\.xlsx$/i.test(path)&&location!=="工作表"?location:text.trim().split("\n")[0]||location).slice(0,96)});
 });
 const index=sections.findIndex(s=>s.index===section);
 if(section!==undefined&&index<0)throw Error("Section unavailable");
 const excerpt=index<0?undefined:items.slice(section,sections[index+1]?.index).map(({text,location})=>{
  if(!/\.xlsx$/i.test(path)||location==="工作表")return text;
  const cell=JSON.parse(text);
  return location+"  "+String(cell.formula?"="+cell.formula:cell.value);
 }).join("\n").slice(0,1600);
 return {sections:sections.slice(0,500),count:items.length,limited:sections.length>500,
  ...(section!==undefined?{excerpt,location:items[section].location,signature:signature(items[section].text)}:{})};
}
export function registerSections(server:PluginServerContext){
 server.handle(sectionsRpc,async({workspace,path,version,section},{paseo})=>{
  const dir=(await paseo.workspaces.ref(workspace).refresh())?.workspaceDirectory;
  if(!dir)throw Error("Workspace unavailable");
  const page=await readDocument(dir,{path,version,limit:40,offset:0},undefined,"compare");
  const {limited,...result}=divide(page.items,path,section);
  return {...result,version:page.version,partial:limited||page.partial||page.nextOffset!==null};
 });
}
