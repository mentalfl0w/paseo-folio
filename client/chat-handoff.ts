import type {PluginComposer} from "@getpaseo/plugin/client";
import {sourceId} from "../shared/excerpt";
import {tr} from "./lang";
import {sentDraft,readFiles,saveFiles} from "./drafts";
import type {Hit} from "../shared/search";

export function fileItem(path:string,url:string,quote=""){
  const folder=path.slice(0,Math.max(0,path.lastIndexOf("/")));
  return {
    id:crypto.randomUUID(),resourceType:"file-reference",url,
    title:path.split("/").pop()!,
    identifier:(quote?tr("文件摘录","File excerpt"):tr("文件路径","File path"))+(folder?" · "+folder:""),
    text:quote?tr("参考摘录","Reference excerpt")+" "+JSON.stringify(path)+"\n"+quote:
      tr("工作区文件路径（未附正文）","Workspace file path (contents not attached)")+" "+JSON.stringify(path),
  };
}

type Transfer={
  action:"upload"|"skills";prompt:string;draft:string;text:string;filesKey:string;
  refs:Hit[];directory:string;provider:string;
};
// Only the newly created agent may consume this draft. Leave the home copy
// intact until Paseo has accepted the text and every reference.
const pending=new Map<string,Transfer>();
export function prepareChat(scope:string,value:Transfer){
  pending.set(scope,value);
  setTimeout(()=>{if(pending.get(scope)===value)pending.delete(scope)},60000);
}
export function receiveChat(scope:string,directory:string,composer:PluginComposer,url:string){
  const task=pending.get(scope);
  if(!task||task.directory!==directory||composer.agent.provider!==task.provider)return;
  pending.delete(scope);
  if(composer.prompt||composer.attachments.length)return "occupied";
  const added:string[]=[];
  try{
    for(const ref of task.refs){
      const item=fileItem(ref.path,url,ref.location==="文件名"&&ref.excerpt===ref.path.split("/").pop()?"":ref.excerpt);
      composer.addAttachment({sourceId,item});
      added.push(item.id);
    }
    if(task.prompt)composer.setPrompt(task.prompt);
  }catch{
    for(const itemId of added)composer.removeAttachment({sourceId,itemId});
    return "failed";
  }
  sentDraft(task.draft,task.text);
  if(readFiles(task.filesKey)===task.refs)saveFiles(task.filesKey,[]);
  return task.action;
}
