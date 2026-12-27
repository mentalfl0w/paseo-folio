import {tr} from "./lang";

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
