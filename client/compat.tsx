import {tr} from "./lang";
import {uiSize} from "./visual";
import React,{useMemo} from "react";
import {Text,View} from "react-native";
import {useFileBytes,type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {HtmlFrame} from "@getpaseo/plugin/client/ui";
import {adapter} from "../shared/preview";
import {engines} from "./preview-engines";
import {useReading} from "./reading";
import {Desk} from "./desk";
import {useDesk} from "./display";
import {FileMark} from "./file-mark";
import {palette} from "./visual";
import {previewStyle} from "./preview-style";

export function Compatibility(props:PluginFilePanelProps){
 if(props.file.size>8388608)return <Text style={{color:props.theme.colors.foreground,padding:20}}>{tr("超过 8 MB，请用原应用打开。","Over 8 MB. Open in the original app.")}</Text>;
 return <Preview key={JSON.stringify([props.file.path,props.file.modifiedAt])} {...props}/>;
}
function Preview(props:PluginFilePanelProps){
 const {file,theme}=props,c=theme.colors,v=palette(c);
 const state=useFileBytes(file),reading=useReading(props);
 const bytes=state.status==="ready"?state.bytes:null;
 const html=useMemo(()=>{
  if(!bytes)return "";
  try{
   const id=adapter(file.extension,bytes);
   let raw="";
   for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; base-uri 'none'; form-action 'none'"><style>${previewStyle}</style><body data-kind="${id}" data-file="${btoa(raw)}"><nav></nav><main></main><script>${engines[id]}</script>`;
  }catch{return ""}
 },[bytes,file.extension]);
 const simple=useDesk();
 return <Desk {...props} reading={reading}><View style={{flex:1,backgroundColor:v.canvas}}>
  {(!simple||props.layout.platform!=="web")&&<View style={{flexDirection:"row",alignItems:"center",paddingHorizontal:16,paddingVertical:10,gap:10,backgroundColor:c.surface0,borderBottomColor:c.border,borderBottomWidth:1}}>
   <FileMark theme={theme} path={file.name} compact/>
   <Text numberOfLines={1} style={{flex:1,fontWeight:"600",fontSize:uiSize(theme,14),color:v.ink}}>{file.name}</Text>
   <Text style={{fontSize:uiSize(theme,12),color:v.emphasis,paddingHorizontal:10,paddingVertical:5,borderRadius:7,backgroundColor:v.soft}}>{file.extension==="ofd"?tr("只读 · 未验签","Read only · Signature unverified"):tr("只读预览","Read-only preview")}</Text>
  </View>}
  {html?<HtmlFrame ref={reading.frame} html={html+reading.script} onMessage={reading.receive} fill scrollEnabled/>:
   <Text style={{padding:26,color:c.foregroundMuted}}>{state.status==="loading"?tr("正在打开…","Opening…"):tr("无法识别文件内容，请使用原应用打开。","Unsupported content. Open with the original app.")}</Text>}
 </View></Desk>;
}
