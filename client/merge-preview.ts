import {tr} from "./lang";
import {useEffect,useState} from "react";
import {useRpc} from "@getpaseo/plugin/client";
import {previewRpc,type MergeInput} from "../shared/merge";

// Replace only the data payload in the existing preview template.
export function previewHtml(html:string,data:string){
 if(!/^[a-zA-Z0-9+/]+=*$/.test(data))throw Error(tr("无效预览","Invalid preview"));
 const re=/(<script id="data" type="application\/octet-stream">|<body data-file=")[a-zA-Z0-9+/]+=*/;
 if(!re.test(html))throw Error(tr("不支持预览","Preview unavailable"));
 return html.replace(re,(_,prefix)=>prefix+data);
}

export function useMergePreview(html:string|undefined,input:MergeInput){
 const run=useRpc(previewRpc),[show,toggle]=useState(false);
 const [result,set]=useState<{key:string;html?:string}>();
 const key=JSON.stringify(input);
 useEffect(()=>{
   if(!show||!html){set(undefined);return}
   let live=true;
   const timeout=setTimeout(async()=>{
     try{
       const {data}=await run(input);
       if(live)set({key,html:previewHtml(html,data)});
     }catch{if(live)set({key})}
   },220);
   return ()=>{live=false;clearTimeout(timeout)};
 },[key,show,html]);
 return {show,toggle,html:show&&result?.key===key?result.html:undefined,
   status:!show?"":result?.key!==key?tr("正在更新合并预览…","Updating merge preview…"):!result.html?tr("无法预览，请检查文件或改动。","Check the file and edits."):""};
}
