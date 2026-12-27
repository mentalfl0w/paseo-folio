import {textPath,isReadable,readerTitle} from "./reader-target";
import {TextReader} from "./text-reader";
import {tr} from "./lang";
import React,{useEffect,useMemo,useState} from "react";
import {View,Text,Pressable} from "react-native";
import {useRpc,useWorkspace,useWorkspaceLayout,type PluginFile,type PluginWorkspacePanelProps} from "@getpaseo/plugin/client";
import {inspectRpc,currentRpc} from "../shared/archive";
import {DocumentPanel} from "./document";
import {uiSize} from "./visual";
type Props=PluginWorkspacePanelProps<{path:string;lineStart?:number;review?:"word";chat?:string}>;

// Folio previews are read-only. Editing the original remains in Paseo’s file panel.
export function ReaderPanel(props:Props){
 const {workspaceId,params:{path},host,tab,theme}=props;
 const w=useWorkspace(workspaceId),layout=useWorkspaceLayout(workspaceId);
 const dir=w?.hostId===host.id?w.directory:null;
 const inspect=useRpc(inspectRpc),current=useRpc(currentRpc);
 const [retry,bump]=useState(0);
 const key=JSON.stringify([host.id,workspaceId,dir,path,retry]);
 const [info,set]=useState<{key:string;stamp:string;size:number;error?:string}>();
 const name=path.split("/").pop()!;
 useEffect(()=>{tab.setTitle(readerTitle(name))},[tab.setTitle,name]);
 useEffect(()=>{
   if(!dir||!isReadable(path))return;
   let live=true;
   const failed=(error:string)=>live&&set({key,error,size:0,stamp:""});
   inspect({workspace:workspaceId,path}).then(r=>{
    if(!live)return;
    if(r.status!=="ready")return failed(r.status==="large"?tr("仅支持 5 MB 以内的文档","Documents up to 5 MB only"):tr("文件已移动或当前无法读取。","File moved or unavailable."));
    set({key,stamp:r.stamp??"",size:r.size});
   }).catch(()=>failed(tr("暂时无法读取，请检查连接。","Cannot read. Check your connection.")));
   return ()=>{live=false};
 },[key,inspect]);
 const file=useMemo<PluginFile|undefined>(()=>{
   if(!dir||info?.key!==key||info.error)return;
   const denied=async():Promise<never>=>{throw Error(tr("请从 Paseo 文件标签操作原件。","Use the Paseo file tab for the original."))};
   return {path:dir.replace(/[\\/]$/,"")+"/"+path,name,extension:path.split(".").pop()!.toLowerCase(),size:info.size,modifiedAt:info.stamp,
     mimeType:textPath(path)?"text/plain":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
     readBytes:()=>current({workspace:workspaceId,path}),readText:denied,url:denied,writeBytes:denied,writeText:denied,
     watch(listener){
       let live=true,checking=false,stamp=info.stamp;
       const check=async()=>{
         if(!live||checking||!stamp||!layout.get().panes.some(p=>p.activeTabId===tab.id))return;
         checking=true;
         try{
           const next=await inspect({workspace:workspaceId,path});
           if(!live||next.stamp===stamp)return;
           stamp=next.stamp??"";
           listener({type:next.status==="ready"?"changed":"deleted"});
         }catch{/* A disconnect is not a deletion. */}
         finally{checking=false}
       };
       const timer=setInterval(check,8000);
       const stop=layout.subscribe(()=>void check());
       return ()=>{live=false;clearInterval(timer);stop()};
     }};
 },[key,info,current,inspect,layout,tab.id]);
 if(file&&textPath(path))return <TextReader key={key} {...props} file={file} path={path}/>;
 if(file)return <DocumentPanel {...props} file={file} initialReview={props.params.review==="word"} originTab={props.params.chat} snapshot/>;
 const error=!isReadable(path)?tr("文档路径无效。","Invalid document path."):info?.key===key?info.error:undefined;
 return <View style={{padding:20,gap:10}}>
  <Text accessibilityLiveRegion="polite" style={{color:theme.colors.foreground,fontSize:uiSize(theme,16)}}>{error||tr("正在打开文档…","Opening document…")}</Text>
  {error&&<Pressable accessibilityRole="button" style={{padding:12}} onPress={()=>bump(v=>v+1)}><Text style={{fontSize:uiSize(theme,16),color:theme.colors.foreground}}>{tr("重新读取","Reload")}</Text></Pressable>}
 </View>
}
