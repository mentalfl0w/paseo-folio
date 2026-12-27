import React,{useRef,useState} from "react";
import {View,Text,Pressable} from "react-native";
import {usePaseo,useRpc,useWorkspace,type PluginScreenProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {deliveryKey} from "../shared/deliveries";
import {reviewRpc} from "../shared/review";
import {palette,uiSize} from "./visual";
import {tr} from "./lang";

// Use the same host receipt as the workspace's Outputs list. Never infer
// approval from saving a file, or from its name after an external edit.
export function ApproveCopy({workspace,path,sha256,theme,show}:{
 workspace:string;path:string;sha256:string;theme:PluginScreenProps["theme"];show?:()=>void;
}){
 const api=usePaseo(),space=useWorkspace(workspace),run=useRpc(reviewRpc);
 const lock=useRef(false),[state,set]=useState<"idle"|"busy"|"saved"|"changed"|"error">("idle");
 const v=palette(theme.colors),label={fontSize:uiSize(theme,14),color:v.ink};
 async function approve(){
  if(!space||lock.current)return;
  lock.current=true;set("busy");
  try{
   const result=await run({workspace,path,expected:sha256,op:"approve"});
   if(result.status==="stale"){set("changed");return}
   if(result.status!=="ready"||result.receipt?.decision!=="approved"||result.receipt.version!==sha256||!result.stamp)throw Error();
   const handle=api.workspaces.ref(space.ref);
   if((await handle.refresh())?.workspaceDirectory!==space.directory)throw Error();
   await handle.setMetadata({[deliveryKey(path)]:{path,stamp:result.stamp,at:result.receipt.at,review:result.receipt}});
   set("saved");
  }catch{set("error")}finally{lock.current=false}
 }
 return <View style={{gap:8}}>
  <Text accessibilityLiveRegion="polite" style={{...label,color:v.muted}}>{state==="saved"?tr("已确认此版本，可在工作区成果中查看。","Approved and saved in Deliverables."):
   state==="changed"?tr("文件已变化，请重新打开核对。","File changed. Reopen it to review."):
   state==="error"?tr("副本已保存，确认失败。请重试。","Copy saved. Approval failed. Try again."):
   tr("确认后会记录到工作区成果，不会对外发送。","Approval records this version in Deliverables. Nothing is sent externally.")}</Text>
  {state!=="changed"&&(state!=="saved"||show)&&<Pressable accessibilityRole="button" disabled={!space||state==="busy"} onPress={state==="saved"?show:approve}
   style={{minHeight:44,paddingHorizontal:12,borderRadius:8,backgroundColor:v.accent,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:7}}>
    <Icon name={state==="saved"?"Files":"Check"} size={17} color={v.onAccent}/>
    <Text style={{...label,flexShrink:1,color:v.onAccent}}>{state==="saved"?tr("查看成果","View deliverables"):state==="busy"?tr("正在核对…","Checking…"):tr("确认并收录成果","Approve and track")}</Text>
  </Pressable>}
 </View>
}
