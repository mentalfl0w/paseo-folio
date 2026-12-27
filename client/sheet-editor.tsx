import {tr} from "./lang";
import {uiSize} from "./visual";
import {EditorModes,type Switch} from "./editor-modes";
import {SavedCopyActions,type SavedCopy} from "./saved-copy";
import React,{useMemo,useRef,useState} from "react";
import {View,Text,TextInput,Pressable,ScrollView} from "react-native";
import {useFileBytes,useRpc,useWorkspace,type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {HtmlFrame} from "@getpaseo/plugin/client/ui";
import {sheetCopyInput,sheetCopyRpc,sheetValueEdit,type SheetValueEdit} from "../shared/sheet-edit";
import {sheetCSS,sheetRenderer} from "./sheet-renderer";
import {officePath} from "../shared/reply-files";
export function SheetEditor(props:PluginFilePanelProps & Switch & {exit:()=>void}){
 const c=props.theme.colors;
 const data=useFileBytes(props.file);
 const bytes=data.status==="ready"?data.bytes:null;
 return <View style={{flex:1,minHeight:0}}>
  {bytes?<Edit {...props} bytes={bytes}/>:<View style={{padding:12,gap:8}}><Text style={{color:c.foreground}}>{tr("正在读取工作簿…","Reading workbook…")}</Text><Pressable onPress={props.exit}><Text style={{color:c.foreground}}>{tr("返回阅读","Back to reading")}</Text></Pressable></View>}
 </View>;
}
function Edit({switchMode,bytes:incoming,file,workspaceId,host,theme,tab,navigation,exit}:PluginFilePanelProps&Switch&{bytes:Uint8Array;exit:()=>void}){
 const [bytes]=useState(incoming),c=theme.colors, run=useRpc(sheetCopyRpc),lock=useRef(false);
 const directory=useWorkspace(workspaceId,w=>w.hostId===host.id?w.directory:null);
 const root=directory?.replaceAll("\\","/").replace(/\/$/,"")+"/",absolute=file.path.replaceAll("\\","/");
 const path=directory&&absolute.startsWith(root)?absolute.slice(root.length):null;
 const source=path&&officePath(path)===path?path:null;
 const [changes,setChanges]=useState<SheetValueEdit[]>([]),[blocked,setBlocked]=useState(false),[ready,setReady]=useState(false);
 const [name,setName]=useState(file.name.replace(/\.xlsx$/i,"")+tr("-修订.xlsx","-revised.xlsx")),[error,tell]=useState(""),[busy,wait]=useState(false),[saved,setSaved]=useState<SavedCopy|null>(null),[discard,setDiscard]=useState(false);
 const valid=ready&&!blocked&&changes.length>0&&!!source&&!busy&&!saved;
 const html=useMemo(()=>{
  let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; connect-src 'none'; worker-src blob:; base-uri 'none'; form-action 'none'"><style>${sheetCSS}
html,body{margin:0;width:100%;height:100%;overflow:hidden;font:13px system-ui;color:#283744;background:#fff}
body{display:flex;flex-direction:column}header{flex:none;display:flex;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid #e0e6e3}select{max-width:160px;border:1px solid #c4d1cb;padding:4px 7px;border-radius:5px;background:#fff;color:#27483f}
#status{font-size:12px;line-height:1.3;color:#556a61;flex:1}#grid{position:absolute;top:44px;bottom:0;left:0;right:0;height:calc(100% - 44px);width:100%;min-height:0}.luckysheet-bottom-controll-row{display:none!important}
</style><body data-file="${btoa(raw)}"><header><select id="sheets" aria-label="${tr("工作表","Sheet")}"></select><span id="status" role="status">${tr("正在读取…","Loading…")}</span></header><div id="grid"></div><script>${sheetRenderer}</script></body>`;
 },[bytes]);
 function receive(m:unknown){
  if(!m||typeof m!=="object"||!("kind" in m))return;
  if(m.kind==="sheet-ready"){setReady(true);return;}
  if(m.kind==="sheet-error"){tell(tr("当前工作表不支持值编辑，请返回阅读模式。","Value editing unavailable. Return to reading."));setReady(false);return;}
  if(m.kind==="sheet-changes"&&"changes" in m&&"blocked" in m&&Array.isArray(m.changes)&&m.changes.length<=20&&typeof m.blocked==="boolean"){
   const v=sheetValueEdit.array().safeParse(m.changes);
   if(v.success){setChanges(v.data);setBlocked(m.blocked);}
   else{setBlocked(true);setChanges([]);}
  }
 }
 async function save(){
  if(!valid||lock.current)return;
  lock.current=true;wait(true);tell("");
  try{
   const digest=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes.slice().buffer as ArrayBuffer))).map(x=>x.toString(16).padStart(2,"0")).join("");
   const args=sheetCopyInput.parse({workspace:workspaceId,source,name,sha256:digest,edits:changes});
   const result=await run(args);setSaved(result);tab.setModified(false);
  }catch(e){tell(tr("未保存。请核对新文件名、原文件是否已变化，以及单元格是否支持修改。","Check name, source changes and cell support."));}
  finally{lock.current=false;wait(false);}
 }
 const changed=!!(changes.length||blocked),{setModified}=tab;
 React.useEffect(()=>{setModified(!saved&&(changed||busy));},[setModified,saved,changed,busy]);
 function leave(){if(changed&&!saved&&!discard){setDiscard(true);return;}setModified(false);exit();}
 const btn=(label:string,fn:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" onPress={fn} disabled={disabled} style={{paddingHorizontal:11,paddingVertical:8,borderRadius:6,backgroundColor:primary?"#19734f":c.surface1,opacity:disabled?.5:1}}><Text style={{color:primary?"white":c.foreground,fontWeight:"600",fontSize:uiSize(theme,13)}}>{label}</Text></Pressable>;
 const val=(v:unknown)=>v===null?tr("清空","Clear"):String(v);
 return <View style={{flex:1,minHeight:0,backgroundColor:c.surface1}}>
  {!saved&&<EditorModes theme={theme} mode="review" kind="sheet" switchMode={switchMode} busy={busy} dirty={changed}>
    {changed&&btn(discard?tr("确认放弃","Confirm discard"):tr("放弃改动","Discard edits"),leave,false,busy)}
  </EditorModes>}
  <View style={{paddingHorizontal:15,paddingVertical:7,borderBottomWidth:1,borderColor:c.border,gap:7}}>
   <Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tr("修改已有单元格后按回车确认。公式、富文本及合并区域只读。","Press Enter to confirm edits. Formulas, rich text and merged cells are read only.")}</Text>
   {!source&&<Text style={{color:"#a66a42",fontSize:uiSize(theme,12)}}>{tr("无法确认文件位于当前工作区，只允许查看。","Workspace location unverified. Read only.")}</Text>}
   {blocked&&<Text style={{color:"#a66a42",fontSize:uiSize(theme,12)}}>{tr("存在不支持的修改，请在表格中撤销后重试。","Undo unsupported edits in the sheet first.")}</Text>}
  </View>
  <View style={{flex:1,minHeight:0}}><HtmlFrame html={html} fill scrollEnabled={false} onMessage={receive} csp={{resourceDomains:[],connectDomains:[]}} /></View>
  <View style={{padding:10,borderTopWidth:1,borderColor:c.border,gap:6}}>
   {saved?<SavedCopyActions {...{theme,host,workspaceId,navigation,saved}} exit={leave}/>:<>
    {discard&&<View style={{flexDirection:"row",alignItems:"center",gap:8}}><Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12),flex:1}}>{tr("未保存改动将丢失。","Unsaved changes will be lost.")}</Text>{btn(tr("继续编辑","Keep editing"),()=>setDiscard(false))}</View>}
    <Text style={{color:c.foreground,fontWeight:"600"}}>{changes.length?changes.length+tr(" 个待保存的值"," pending values"):tr("尚无修改","No changes")}</Text>
    {!!changes.length&&<ScrollView nestedScrollEnabled style={{maxHeight:86}}>{changes.map((e,i)=><Text key={i} numberOfLines={2} style={{color:c.foregroundMuted,fontSize:uiSize(theme,12),paddingVertical:3}}>{e.sheet} ! {e.cell}　{val(e.before)} → {val(e.value)}</Text>)}</ScrollView>}
    <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
     <TextInput accessibilityLabel={tr("另存 Excel 文件名","Excel copy name")} value={name} onChangeText={setName} editable={!busy} style={{flex:1,minWidth:0,borderWidth:1,borderColor:c.border,borderRadius:6,paddingHorizontal:9,paddingVertical:7,color:c.foreground,backgroundColor:c.surface1,fontSize:uiSize(theme,13)}}/>
     {btn(busy?tr("正在另存…","Saving copy…"):tr("另存副本","Save a copy"),save,true,!valid)}
    </View>
    {!!error&&<Text accessibilityLiveRegion="polite" style={{fontSize:uiSize(theme,12),color:"#a66a42"}}>{error}</Text>}
   </>}
  </View>
 </View>;
}
