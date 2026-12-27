import {tr} from "./lang";
import {uiSize} from "./visual";
import {EditorModes,type Switch} from "./editor-modes";
import {useSimple} from "./display";
import React,{useMemo,useRef,useState,useEffect} from "react";
import {View,Text,TextInput,Pressable} from "react-native";
import {useFileBytes,useRpc,useWorkspace,type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {HtmlFrame,type HtmlFrameHandle} from "@getpaseo/plugin/client/ui";
import {freeWordInput,freeWordRpc,freeSheetInput,freeSheetRpc,freePresentationInput,freePresentationRpc,freeWordEncodedLimit} from "../shared/free-office";
import {officePath} from "../shared/reply-files";
import {htmlFor,type Kind} from "./editor-frame";
import {palette} from "./visual";
import {draftGetRpc,draftPutRpc,draftDeleteRpc,type DraftRecord} from "../shared/draft";
import {SavedCopyActions,type SavedCopy} from "./saved-copy";
type Props=Switch&Pick<PluginFilePanelProps,"file"|"workspaceId"|"host"|"theme"|"tab"|"navigation"> & {exit:()=>void};
const config={
 word:{label:"Word",ext:"docx",note:tr("组件重建 DOCX · 不保证原版式","DOCX rebuild · Layout may change"),scope:tr("可修改文字、样式及结构；复杂版式与高级对象可能变化。","Edit text, styles and structure. Complex layouts and objects may change.")},
 sheet:{label:"Excel",ext:"xlsx",note:tr("组件重建 XLSX · 不保证原版式","XLSX rebuild · Layout may change"),scope:tr("可改公式和样式。跨表公式、图表、隐藏页和复杂格式不受支持。","Edit formulas and styles. Cross-sheet formulas, charts, hidden sheets and complex formats are unsupported.")},
 presentation:{label:"PowerPoint",ext:"pptx",note:tr("PPTXjs · 保留未修改的部件","PPTXjs · Keeps unchanged parts"),scope:tr("可改文字、样式和页面顺序。图表数据仅保留。","Edit text, styles and slide order. Chart data is preserved only.")}
};
async function digest(bytes:Uint8Array){return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes.slice().buffer as ArrayBuffer))).map(x=>x.toString(16).padStart(2,"0")).join("");}
export function FreeOfficePanel(p:PluginFilePanelProps&Switch&{exit:()=>void;kind:Kind}){
 const state=useFileBytes(p.file);
 return state.status==="ready"?<FreeOfficeEditor {...p} incoming={state.bytes}/>:<View style={{padding:12,gap:8}}><Text style={{color:p.theme.colors.foreground}}>{tr("正在载入文件…","Loading file…")}</Text><Pressable accessibilityRole="button" onPress={p.exit}><Text style={{color:p.theme.colors.foreground}}>{tr("返回阅读","Back to reading")}</Text></Pressable></View>;
}
export function FreeOfficeEditor({switchMode,incoming,kind,workspaceId,host,file,theme,tab,navigation,exit}:Props&{incoming:Uint8Array;kind:Kind}){
 const c=theme.colors,v=palette(c),cfg=config[kind];
 const runWord=useRpc(freeWordRpc),runSheet=useRpc(freeSheetRpc),runPpt=useRpc(freePresentationRpc);
 const schema=kind==="word"?freeWordInput:kind==="sheet"?freeSheetInput:freePresentationInput;
 const [original]=useState(incoming),[bytes,setBytes]=useState(incoming);
 const getDraft=useRpc(draftGetRpc),putDraft=useRpc(draftPutRpc),deleteDraft=useRpc(draftDeleteRpc);
 const getter=useRef(getDraft);getter.current=getDraft;
 const [checkpoint,setCheckpoint]=useState<DraftRecord|null>(null),[originalHash,setHash]=useState("");
 const [draftState,setDraftState]=useState<"loading"|"ready"|"failed">("loading"),[retry,setRetry]=useState(0),[notice,setNotice]=useState("");
 const [restored,setRestored]=useState(false),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false);
 const [saved,setSaved]=useState<SavedCopy|null>(null),[discard,setDiscard]=useState(false),[error,setError]=useState(""),[ready,setReady]=useState(false);
 const simple=useSimple();
 const [rename,setRename]=useState(false);
 const [showRibbon,setRibbon]=useState(true);
 const [name,setName]=useState(file.name.replace(/\.[^.]+$/,"")+tr("-编辑.","-edited.")+cfg.ext);
 const frame=useRef<HtmlFrameHandle>(null),lock=useRef(false),pending=useRef<{id:string;name:string;draft:boolean;timer:ReturnType<typeof setTimeout>}|null>(null);
 const directory=useWorkspace(workspaceId,w=>w.hostId===host.id?w.directory:null);
 const root=directory?.replaceAll("\\","/").replace(/\/$/,"")+"/",absolute=file.path.replaceAll("\\","/");
 const path=directory&&absolute.startsWith(root)?absolute.slice(root.length):null,source=path&&officePath(path)===path?path:null;
 const modified=dirty||restored;
 const {setModified}=tab;
 useEffect(()=>{if(draftState==="ready")setModified(!saved&&(modified||busy));},[setModified,saved,modified,busy,draftState]);
 useEffect(()=>{
  let active=true;setDraftState("loading");
  if(!source)return ()=>{active=false};
  getter.current({workspace:workspaceId,source}).then(({draft})=>{
   if(active){setCheckpoint(draft);setDraftState("ready");}
  }).catch(()=>{if(active)setDraftState("failed")});
  return ()=>{active=false};
 },[workspaceId,host.id,source,retry]);
 useEffect(()=>{let alive=true;digest(original).then(h=>{if(alive)setHash(h)}).catch(()=>{if(alive)setError(tr("无法计算原件摘要，禁止保存。","Cannot verify original. Saving disabled."))});return()=>{alive=false;if(pending.current)clearTimeout(pending.current.timer);pending.current=null;};},[original]);
 const dark=!v.light;
 const html=useMemo(()=>htmlFor(kind,bytes,file,dark),[kind,bytes,file.name,dark]);
 const prefix=kind+"-free";
 function release(id:string){try{frame.current?.postMessage({kind:prefix+"-release",id});}catch{}}
 function unlock(){lock.current=false;setBusy(false);}
 async function publish(req:{id:string;name:string;draft:boolean},data:string){
  try{
   if(!source||!originalHash)throw Error(tr("未确认原件","Original unverified"));
   const payload=schema.parse({workspace:workspaceId,source,name:req.name,sha256:originalHash,data});
   if(req.draft){
    await putDraft({...payload,expected:checkpoint?.revision??null});
    setModified(false);exit();return;
   }
   const result=await (kind==="word"?runWord(payload):kind==="sheet"?runSheet(payload):runPpt(payload));
   // The file write has succeeded; a failed draft cleanup is not a failed save.
   setSaved(result);setModified(false);
   frame.current?.postMessage({kind:prefix+"-saved",id:req.id});
   if(checkpoint){
    try{const r=await deleteDraft({workspace:workspaceId,source,expected:checkpoint.revision});if(!r.removed)setNotice(tr("副本已保存；草稿已变化或不存在，未删除其他版本。","Copy saved. Draft changed or missing. Other versions kept."));}
    catch{setNotice(tr("副本已保存；主机草稿清理失败，下次打开可检查。","Copy saved. Could not clear the host draft. Check next time."));}
   }
   setCheckpoint(null);
  }catch(e){release(req.id);setError(req.draft?tr("未暂存：草稿可能已更新、空间已满或原件已变化。改动仍在编辑器内，请另存副本或重试。","Draft not saved. Check for updates, storage limits or source changes. Edits remain here. Save a copy or retry."):tr("未保存：请核对新文件名、原文件是否变化，以及文件支持范围。","Check the new name, source version and format."));}
  finally{unlock();}
 }
 function receive(m:unknown){
  if(!m||typeof m!=="object"||!("kind" in m))return;
  if(m.kind===(kind==="word"?"word-ready":prefix+"-ready")){setReady(true);setError("");return;}
  if(m.kind===(kind==="word"?"word-error":prefix+"-error")){setReady(false);setError("text" in m&&typeof m.text==="string"?m.text.slice(0,200):tr("当前文件不支持自由编辑","Editing unavailable for this file"));return;}
  if(kind==="word" && m.kind==="word-free-toolbar-state" && "visible" in m && typeof m.visible==="boolean"){setRibbon(m.visible);return;}
  if(m.kind===prefix+"-dirty"&&"dirty" in m&&typeof m.dirty==="boolean"){setDirty(m.dirty);return;}
  if(m.kind==="word-notice"){setError(tr("请使用下方的另存编辑副本。","Use Save edited copy below."));return;}
  const req=pending.current;
  if(!req||!("id" in m)||m.id!==req.id)return;
  if(m.kind===prefix+"-export-error"){
   clearTimeout(req.timer);pending.current=null;setError("text" in m&&typeof m.text==="string"?m.text.slice(0,200):tr("导出失败","Export failed"));release(req.id);unlock();
  }else if(m.kind===prefix+"-exported"&&"data" in m&&typeof m.data==="string"){
   clearTimeout(req.timer);pending.current=null;
   if(m.data.length>freeWordEncodedLimit){release(req.id);unlock();setError(tr("文件超过 5 MB","File exceeds 5 MB"));return;}
   void publish(req,m.data);
  }
 }
 function save(draft=false){
  if(!ready||!modified||!source||!originalHash||!frame.current||saved||lock.current)return;
  if(!schema.safeParse({workspace:workspaceId,source,name,sha256:originalHash,data:"AAAA"}).success){setError(tr("请输入不与原件同名的新 ","Choose a different ")+cfg.ext.toUpperCase()+tr(" 文件名"," file name"));return;}
  lock.current=true;setBusy(true);setError("");setDiscard(false);
  const id=globalThis.crypto.randomUUID(),timer=setTimeout(()=>{release(id);pending.current=null;unlock();setError(tr("导出超时，请重试。","Export timed out. Retry."));},30000);
  pending.current={id,name,draft,timer};
  try{frame.current.postMessage({kind:prefix+"-export",id,restored});}catch{clearTimeout(timer);pending.current=null;unlock();setError(tr("无法连接编辑组件","Editor unavailable"));}
 }
 async function discardCheckpoint(){
  if(!checkpoint||!source)return true;
  if(lock.current)return false;
  lock.current=true;setBusy(true);setError("");
  try{
   const r=await deleteDraft({workspace:workspaceId,source,expected:checkpoint.revision});
   if(!r.removed){setError(tr("草稿已被其他客户端修改，未删除。请保留改动并另存或重新打开核对。","Another client changed this draft. Save a copy or reopen to check."));return false;}
   setCheckpoint(null);return true;
  }catch{setError(tr("无法删除主机草稿，请检查连接后重试。","Could not delete host draft. Check your connection."));return false;}
  finally{unlock();}
 }
 async function leave(){
  if(busy)return;
  if(modified&&!saved&&!discard){setDiscard(true);return;}
  if(modified&&!saved&&checkpoint&&!await discardCheckpoint())return;
  setModified(false);exit();
 }
 const btn=(label:string,fn:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" onPress={fn} disabled={disabled} style={{paddingHorizontal:11,paddingVertical:9,borderRadius:9,backgroundColor:primary?v.accent:c.surface1,opacity:disabled?.45:1}}><Text style={{color:primary?v.onAccent:c.foreground,fontWeight:primary?"600":"500",fontSize:uiSize(theme,13)}}>{label}</Text></Pressable>;
 if(draftState!=="ready")return <View style={{flex:1,justifyContent:"center",alignItems:"center",padding:20,backgroundColor:c.surface0,gap:12}}>
  <Text style={{fontSize:uiSize(theme,17),fontWeight:"600",color:c.foreground}}>{draftState==="failed"?tr("无法读取主机草稿","Cannot load host draft"):!source?tr("尚未确认工作区文件","Workspace file unverified"):tr("正在检查主机草稿…","Checking host draft…")}</Text>
  <Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tr("为避免覆盖已有草稿，确认状态后再编辑。","Check the existing draft before editing.")}</Text>
  <View style={{flexDirection:"row",gap:8}}>{draftState==="failed"&&btn(tr("重试","Retry"),()=>setRetry(n=>n+1),true)}{btn(tr("返回阅读","Back to reading"),exit)}</View>
 </View>;
 if(checkpoint&&!restored&&!saved)return <View style={{flex:1,justifyContent:"center",alignItems:"center",padding:20,backgroundColor:c.surface0}}>
  <View style={{maxWidth:460,gap:14,borderColor:c.border,borderWidth:1,borderRadius:12,padding:20}}>
   <Text style={{fontSize:uiSize(theme,19),fontWeight:"600",color:c.foreground}}>{tr("恢复暂存草稿","Restore saved draft")}</Text><Text style={{fontSize:uiSize(theme,14),color:c.foregroundMuted}}>{!originalHash?tr("正在核对原件…","Checking original…"):originalHash===checkpoint.sha256?tr("草稿已暂存在主机。恢复后可以继续编辑，另存时会保留原件。","Host draft saved. Restore to continue and save a separate copy."):tr("原件已发生变化，不能恢复此草稿。","Original changed. Cannot restore this draft.")}</Text>
   <Text style={{color:c.foreground,fontSize:uiSize(theme,14)}}>{checkpoint.name}</Text><Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{tr("暂存时间：","Saved at")}{new Date(checkpoint.at).toLocaleString(tr("zh-CN","en-US"),{hour12:false})}</Text>
   <View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>
    {btn(tr("恢复草稿","Restore draft"),()=>{try{setBytes(Uint8Array.from(atob(checkpoint.data),x=>x.charCodeAt(0)));setName(checkpoint.name);setRestored(true);setReady(false);}catch{setError(tr("草稿无法解码","Cannot decode draft"));}},true,busy||!originalHash||originalHash!==checkpoint.sha256)}
    {btn(discard?tr("确认丢弃草稿","Confirm discard"):tr("丢弃草稿，从原件开始","Discard draft and start from original"),async()=>{if(!discard){setDiscard(true);return;}if(await discardCheckpoint()){setModified(false);setDiscard(false);}},false,busy)}
    {btn(tr("返回阅读","Back to reading"),exit,false,busy)}
   </View>
   {!!error&&<Text style={{color:"#a35c35"}}>{error}</Text>}
  </View>
 </View>;
 return <View style={{flex:1,minHeight:0,backgroundColor:c.surface0}}>
  {!saved&&<EditorModes theme={theme} kind={kind} mode="free" switchMode={switchMode} busy={busy} dirty={modified}>
   {kind==="word"&&btn(showRibbon?tr("收起工具栏","Hide toolbar"):tr("展开工具栏","Show toolbar"),()=>{
    frame.current?.postMessage({kind:"word-free-ribbon",id:"toolbar",visible:!showRibbon});

   },false,!ready||busy)}
   {modified&&btn(discard?tr("确认放弃","Confirm discard"):tr("放弃改动","Discard edits"),leave,false,busy)}
  </EditorModes>}
  <View style={{flex:1,minHeight:0}}><HtmlFrame ref={frame} html={html} fill scrollEnabled={false} onMessage={receive} csp={{resourceDomains:[],connectDomains:[]}}/></View>
  <View style={{padding:12,borderTopWidth:1,borderColor:c.border,gap:8}}>
   {saved?<><SavedCopyActions {...{theme,host,workspaceId,navigation,saved}} exit={leave}/>{!!notice&&<Text style={{color:"#a35c35",fontSize:uiSize(theme,12)}}>{notice}</Text>}</>:<>
    {<Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{kind==="word"?tr("复杂版式、图片和脚注可能变化。只核对文字可切换到审阅。","Complex layouts, images and footnotes may change. Use Review to check text only."):cfg.scope} {tr("需手动保存，原件保留。","Save manually. Original preserved.")}</Text>}
    {discard&&<View style={{flexDirection:"row",alignItems:"center",gap:8}}><Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted,flex:1}}>{tr("未保存改动和暂存草稿将丢失。","Unsaved edits and saved drafts will be lost.")}</Text>{btn(tr("继续编辑","Keep editing"),()=>setDiscard(false))}</View>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={{fontSize:uiSize(theme,12),color:"#a35c35"}}>{error}</Text>}
    <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:8}}>
     <View style={{flex:simple?1:undefined,minWidth:110,gap:4}}>
     <Text style={{fontSize:uiSize(theme,13),fontWeight:"500",color:modified?v.emphasis:c.foregroundMuted}}>{ready?(modified?tr("有未保存改动","Unsaved edits"):tr("未修改","Unchanged")):tr("尚未就绪","Not ready")}</Text>
     {simple&&<Pressable accessibilityRole="button" accessibilityLabel={tr("修改副本名称","Rename copy")} onPress={()=>setRename(!rename)}><Text numberOfLines={1} style={{fontSize:uiSize(theme,12),color:v.emphasis}}>{rename?tr("收起文件名","Hide file name"):tr("副本 · ","Copy · ")+name+"  ✎"}</Text></Pressable>}
     </View>
     {(!simple||rename||!!error)&&<TextInput accessibilityLabel={tr("另存 ","Save as ")+cfg.label+tr(" 文件名"," file name")} value={name} onChangeText={setName} editable={!busy} style={{flex:1,minWidth:110,paddingHorizontal:9,paddingVertical:7,borderWidth:1,borderColor:c.border,borderRadius:6,color:c.foreground,backgroundColor:c.surface1,fontSize:uiSize(theme,13)}}/>}
     {btn(tr("暂存并返回","Save draft and return"),()=>save(true),false,!ready||!modified||busy||!source||!originalHash)}
     {btn(busy?tr("正在导出…","Exporting…"):tr("另存编辑副本","Save edited copy"),()=>save(),true,!ready||!modified||busy||!source||!originalHash)}
    </View>
    {simple&&!rename&&kind==="word"&&<Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{tr("仅手动保存 · 原件保留，副本排版可能变化","Manual save · Original kept. Layout may change.")}</Text>}
   </>}
  </View>
 </View>;
}
