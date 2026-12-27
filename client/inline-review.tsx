import {tr} from "./lang";
import {documentTarget} from "./reader-target";
import {uiSize} from "./visual";
import React,{useState} from "react";
import {Text,View,Pressable} from "react-native";
import {useRpc,useWorkspace,useWorkspaceLayout,type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {revisionChains} from "../shared/lineage";
import {versionDiffRpc,type Change} from "../shared/version-diff";
import {MergeReview} from "./merge-review";
import {palette} from "./visual";

type Entry=ReturnType<typeof revisionChains>[number][number];
type Session={before:Entry;current:Entry;changes:Change[];html:string};
type Props=Pick<PluginFilePanelProps,"workspaceId"|"theme"|"file"|"host">;
export function useInlineReview({workspaceId:workspace,theme,file,host}:Props,html:string,bytes:Uint8Array|null|undefined){
 const w=useWorkspace(workspace),api=useWorkspaceLayout(workspace),diff=useRpc(versionDiffRpc);
 const [session,start]=useState<Session>(),[busy,wait]=useState(false),[error,fail]=useState("");
 const v=palette(theme.colors);
 const root=w?.directory?.replaceAll("\\","/").replace(/\/$/,"")+"/";
 const path=file.path.replaceAll("\\","/");
 const matches=w?.hostId===host.id&&path.startsWith(root)?revisionChains(w.metadata).filter(c=>c.at(-1)?.path===path.slice(root.length)&&c.at(-1)?.kind==="agent"):[];
 const chain=matches.length===1?matches[0]:null;
 async function load(){
  if(!chain||!bytes||busy)return;
  const current=chain.at(-1)!,before=chain.at(-2)!;
  wait(true);fail("");
  try{
   const digest=await crypto.subtle.digest("SHA-256",bytes.slice().buffer as ArrayBuffer);
   if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")!==current.sha256)throw Error();
   const ref=(r:Entry)=>({path:r.path,version:r.sha256});
   const result=await diff({workspace,before:ref(before),after:ref(current)});
   if(result.partial||!result.changes.length)fail(result.partial?tr("未能完整读取，请在文件列表查看对比。","Partial read. Compare in the file list."):tr("未发现文字改动。","No text changes."));
   else start({before,current,changes:result.changes,html});
  }catch{fail(tr("无法核对版本，请重新打开文件。","Cannot verify version. Reopen file."))}finally{wait(false)}
 }
 const trigger=chain&&html?<View style={{flexDirection:"row",alignItems:"center",gap:8,flexWrap:"wrap"}}>
  {!!error&&<Text style={{color:v.ink,fontSize:uiSize(theme,13)}}>{error}</Text>}
  <Pressable accessibilityRole="button" disabled={busy} onPress={load} style={{backgroundColor:v.soft,paddingHorizontal:11,paddingVertical:8,borderRadius:8,flexDirection:"row",gap:6}}>
   <Icon name="FileText" size={16} color={v.emphasis}/><Text style={{fontSize:uiSize(theme,13),color:v.emphasis,fontWeight:"600"}}>{busy?tr("正在核对…","Checking…"):tr("审阅 AI 改动","Review AI edits")}</Text>
  </Pressable>
 </View>:null;
 const panel=session&&root+session.current.path===path?<MergeReview {...session} {...{theme,workspace}} close={()=>start(undefined)}
   open={name=>{api.open(documentTarget(name),{placement:{type:"focused"}});start(undefined)}}/>:null;
 return {trigger,panel,open:trigger&&bytes?load:undefined};
}

