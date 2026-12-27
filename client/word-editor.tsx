import {tr} from "./lang";
import {uiSize} from "./visual";
import {EditorModes,type Switch} from "./editor-modes";
import {FreeOfficeEditor} from "./free-editor";
import {SavedCopyActions,type SavedCopy} from "./saved-copy";
import React,{useMemo,useRef,useState} from "react";
import {View,Text,TextInput,Pressable,ScrollView} from "react-native";
import {useRpc,useWorkspace,type PluginFilePanelProps} from "@getpaseo/plugin/client";
import {HtmlFrame,type HtmlFrameHandle} from "@getpaseo/plugin/client/ui";
import {wordCopyInput,wordCopyRpc,wordEdit,type WordEdit} from "../shared/word-review";
import type {EditProposal} from "../shared/reply-files";
import {documentPath} from "../shared/reply-files";
import {stage} from "./tasks";
import {palette} from "./visual";
import {wordRenderer} from "./word-renderer";
function encode(b:Uint8Array){let raw="";for(let i=0;i<b.length;i+=8192)raw+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(raw);}
const json64=(v:unknown)=>encode(new TextEncoder().encode(JSON.stringify(v)));
const key=(e:WordEdit)=>JSON.stringify(e);
type Decision="accept"|"reject";
type Props=Switch&Pick<PluginFilePanelProps,"file"|"workspaceId"|"host"|"theme"|"tab"|"navigation">&{bytes:Uint8Array;proposals?:EditProposal[];free?:boolean;exit:()=>void};
export function WordEditor(p:Props){return p.free?<FreeOfficeEditor {...p} kind="word" incoming={p.bytes}/>:<WordReviewEditor {...p}/>;}
function WordReviewEditor({switchMode,file,workspaceId,host,theme,tab,navigation,bytes:incoming,proposals=[],exit}:Props){
 const c=theme.colors,v=palette(c),run=useRpc(wordCopyRpc),lock=useRef(false);
 const frame=useRef<HtmlFrameHandle>(null);
 const [discard,setDiscard]=useState(false);
 const [bytes]=useState(incoming),[ready,setReady]=useState(false),[blocked,setBlocked]=useState(false),[notice,tell]=useState(""),[error,fail]=useState(""),[quote,setQuote]=useState(""),[eligible,setEligible]=useState<boolean[]>([]),[manual,setManual]=useState<WordEdit[]>([]);
 const [decisions,decide]=useState<Record<string,Decision>>({}),[name,setName]=useState(file.name.replace(/\.docx$/i,"")+tr("-审阅.docx","-review.docx")),[busy,wait]=useState(false),[saved,setSaved]=useState<SavedCopy|null>(null);
 const directory=useWorkspace(workspaceId,w=>w.hostId===host.id?w.directory:null);
 const root=directory?.replaceAll("\\","/").replace(/\/$/,"")+"/",absolute=file.path.replaceAll("\\","/");
 const path=directory&&absolute.startsWith(root)?absolute.slice(root.length):null,source=path&&documentPath(path)===path?path:null;
 const review=proposals.length>0,edits=review?proposals.map(({before,after})=>({before,after})):manual;
 const [proposalData]=useState(()=>json64(proposals.map(({before,after})=>({before,after}))));
 const accepted=edits.filter((e,i)=>decisions[key(e)]==="accept"&&(!review||eligible[i]===true));
 const decided=edits.filter(e=>!!decisions[key(e)]).length;
 const conflict=new Set(accepted.map(e=>e.before)).size!==accepted.length;
 const valid=ready&&!blocked&&!conflict&&!busy&&!saved&&source&&accepted.length>0&&decided===edits.length;
 const html=useMemo(()=>`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; connect-src blob:; worker-src blob:; base-uri 'none'; form-action 'none'"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden;font:13px system-ui;background:#f5f6f6}docen-document{display:block;height:100%;width:100%}#status{position:absolute;top:12px;left:12px;right:12px;padding:10px;background:#fff;border:1px solid #d7dfdc;color:#29483e;z-index:10}#status[hidden]{display:none}</style><body data-file="${encode(bytes)}" data-name="${encode(new TextEncoder().encode(file.name))}" data-theme="${v.light?"light":"dark"}" data-proposals="${proposalData}" data-mode="review"><div id="root"></div><div id="status" role="status">${tr("正在载入 Word 编辑器…","Loading Word editor…")}</div><script type="module">${wordRenderer}</script></body>`,[bytes,file.name,proposalData,v.canvas]);
 function receive(m:unknown){
  if(!m||typeof m!=="object"||!("kind" in m))return;
  if(m.kind==="word-ready"&&"eligible" in m&&Array.isArray(m.eligible)&&m.eligible.length===proposals.length&&m.eligible.every(b=>typeof b==="boolean")){
   setEligible(m.eligible);setReady(true);return;
  }
  if(m.kind==="word-error"){setReady(false);fail(tr("当前文档不适合保真编辑，请返回阅读或选择其他插件。","Use reading mode or another plugin for this file."));return;}
  if(m.kind==="word-notice"){tell(tr("请使用下方的另存副本，或返回阅读。","Save a copy below or return to reading."));return;}
  if(!review&&m.kind==="word-selection"&&"text" in m&&typeof m.text==="string"&&m.text.length<=1500&&"safe" in m){setQuote(m.safe===true?m.text:"");return;}
  if(m.kind==="word-changes"&&"edits" in m&&Array.isArray(m.edits)&&m.edits.length<=12&&"blocked" in m&&typeof m.blocked==="boolean"){
   const p=wordEdit.array().safeParse(m.edits);setBlocked(m.blocked||!p.success||(review&&m.edits.length>0));
   if(review)return;
   if(p.success){setManual(p.data);decide(old=>Object.fromEntries(p.data.filter(e=>old[key(e)]).map(e=>[key(e),old[key(e)]])));}
   else{setManual([]);decide({});}
  }
 }
 function request(){
  if(!source||!quote||manual.length||blocked||review)return;
  stage(host.id,workspaceId,{name:tr("Word 修改建议","Word suggestions"),text:tr("请根据我在草稿里的具体要求审阅下面的选文，不直接修改文件。可提出一项或多项建议，每项使用独立的 folio-edit Markdown 代码块，before 必须是原文唯一、连续、格式一致的文本，after 为替换文本。\n","Review the selection using my draft instructions. Do not edit files. Put each suggestion in a separate folio-edit Markdown block. Use exact original text for before and replacement text for after.\n")+JSON.stringify({path:source,before:quote,after:tr("在此填入建议替换的文本","Enter replacement text here")})});
  tell(tr("已准备选文。请在本工作区对话中点击「插入引用」，补充要求后发送。","Selection ready. Insert the quote in chat, add instructions and send."));
 }
 async function save(){
  if(!valid||lock.current)return;lock.current=true;wait(true);fail("");
  try{const sha256=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes.slice().buffer as ArrayBuffer))).map(x=>x.toString(16).padStart(2,"0")).join("");
   const payload=wordCopyInput.parse({workspace:workspaceId,source,name,sha256,edits:accepted});
   const result=await run(payload);setSaved(result);tab.setModified(false);
  }catch(e){fail(tr("未保存：请核对新文件名、原文件是否变化、原文唯一性及修改范围是否重叠。","Check the new name, source changes, unique matches and overlapping edits."));}
  finally{lock.current=false;wait(false);}
 }
 const changed=!!(blocked||manual.length||decided);
 const {setModified}=tab;
 React.useEffect(()=>{setModified(!saved&&(changed||busy));},[setModified,saved,changed,busy]);
 function leave(){if(changed&&!saved&&!discard){setDiscard(true);return;}setModified(false);exit();}
 const btn=(label:string,fn:()=>void,primary=false,disabled=false,active=false)=><Pressable accessibilityRole="button" onPress={fn} disabled={disabled} style={{paddingHorizontal:10,paddingVertical:8,borderRadius:6,backgroundColor:primary?v.accent:active?v.soft:c.surface1,opacity:disabled?.45:1}}><Text style={{fontSize:uiSize(theme,13),fontWeight:primary||active?"600":"400",color:primary?v.onAccent:active?v.emphasis:c.foreground}}>{label}</Text></Pressable>;
 function setDecision(e:WordEdit,d:Decision){decide(old=>({...old,[key(e)]:d}));}
 return <View style={{flex:1,minHeight:0,backgroundColor:c.surface0}}>
  {!saved&&<EditorModes theme={theme} kind="word" mode="review" busy={busy} dirty={changed} switchMode={review?m=>{if(m==="read")leave();else tell(tr("请先完成建议审阅或返回阅读。","Finish reviewing or return to reading."))}:switchMode}>
    {!review&&btn(tr("请求修改","Request changes"),request,true,!ready||!quote||!!manual.length||blocked||!source)}
    {(changed||review)&&btn(changed?(discard?tr("确认放弃","Confirm discard"):tr("放弃改动","Discard edits")):tr("返回阅读","Back to reading"),leave,false,busy)}
  </EditorModes>}
  {!saved&&<Text numberOfLines={2} style={{paddingHorizontal:15,paddingVertical:7,fontSize:uiSize(theme,13),color:quote?v.emphasis:c.foregroundMuted,backgroundColor:v.canvas}}>
   {review?tr("审阅建议 · 逐条确认后另存副本","Review suggestions individually and save a copy"):quote?tr("已选原文　","Selected text　")+quote:tr("选中文字可请求修改，也可直接改正文。格式调整请用自由编辑。","Select text to request changes or edit directly. Use free editing for formatting.")}
  </Text>}
  {!!notice&&<View style={{paddingHorizontal:12,paddingVertical:5,backgroundColor:c.surface1,flexDirection:"row",gap:6,alignItems:"center"}}><Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12),flex:1}}>{notice}</Text>{btn(tr("关闭","Close"),()=>tell(""))}</View>}
  <View style={{flex:1,minHeight:0}}><HtmlFrame ref={frame} html={html} fill scrollEnabled={false} onMessage={receive} csp={{resourceDomains:[],connectDomains:[]}}/></View>
  <View style={{paddingHorizontal:12,paddingVertical:9,gap:8,borderTopWidth:1,borderColor:c.border,backgroundColor:c.surface0}}>
   {saved?<SavedCopyActions {...{theme,host,workspaceId,navigation,saved}} exit={leave}/>:<>
    {discard&&<View style={{flexDirection:"row",alignItems:"center",gap:8}}><Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted,flex:1}}>{tr("未保存的审阅或修改将丢失。","Unsaved reviews and edits will be lost.")}</Text>{btn(tr("继续编辑","Keep editing"),()=>setDiscard(false))}</View>}
    {blocked?<Text style={{fontSize:uiSize(theme,13),color:"#a35c35"}}>{tr("部分修改无法保留原排版，请先撤销，或在自由编辑中重新修改。","Undo edits that change layout or redo them in free editing.")}</Text>:
     <View style={{flexDirection:"row",alignItems:"center",gap:8,flexWrap:"wrap"}}><Text style={{fontSize:uiSize(theme,14),fontWeight:"600",color:c.foreground,flex:1}}>{edits.length?edits.length+tr(" 项修改 · 接受 "," edits · Accepted ")+accepted.length+tr(" 项"," items"):tr("未修改 · 原件保留","Unchanged · Original kept")}</Text>{edits.length>0&&btn(tr("接受可用建议","Accept available suggestions"),()=>decide(Object.fromEntries(edits.map((e,i)=>[key(e),!review||eligible[i]?"accept":"reject"]))),false,!ready||busy)}</View>}
    {!blocked&&!!edits.length&&<ScrollView nestedScrollEnabled style={{maxHeight:246}} contentContainerStyle={{gap:8}}>{edits.map((e,i)=>{
     const d=decisions[key(e)],ok=!review||eligible[i]===true;
     return <View key={key(e)+i} style={{borderWidth:1,borderColor:v.line,borderRadius:7,padding:9,gap:5}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:6}}><Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted,flex:1}}>{ok?(d==="accept"?tr("已接受","Accepted"):d==="reject"?tr("已拒绝","Rejected"):tr("待确认","Needs approval")):tr("原文无法唯一、安全定位","Cannot uniquely locate source")}</Text>{btn(tr("接受 ","Accept ")+(i+1),()=>setDecision(e,"accept"),false,!ready||!ok||busy,d==="accept")}{btn(tr("拒绝 ","Reject ")+(i+1),()=>setDecision(e,"reject"),false,busy,d==="reject")}</View>
      <View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>
       <View style={{flex:1,minWidth:130,gap:3}}><Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{tr("原文","Before")}</Text><Text selectable style={{fontSize:uiSize(theme,14),color:c.foreground,backgroundColor:c.surface1,padding:5,borderRadius:4}}>{e.before}</Text></View>
       <View style={{flex:1,minWidth:130,gap:3}}><Text style={{color:v.ink,fontSize:uiSize(theme,12)}}>{tr("建议","Suggestion")}</Text><Text selectable style={{fontSize:uiSize(theme,14),color:c.foreground,backgroundColor:d==="reject"?c.surface1:v.tint,padding:5,borderRadius:4}}>{e.after}</Text></View>
      </View>
     </View>;
    })}</ScrollView>}
    {conflict&&<Text style={{fontSize:uiSize(theme,12),color:"#a35c35"}}>{tr("同一原文有多项互斥建议，请仅接受其中一项。","Conflicting suggestions. Accept only one per passage.")}</Text>}
    <View style={{flexDirection:"row",alignItems:"center",gap:8}}><TextInput accessibilityLabel={tr("另存 Word 文件名","Word copy name")} value={name} onChangeText={setName} editable={!busy} style={{flex:1,minWidth:0,paddingHorizontal:9,paddingVertical:7,borderWidth:1,borderColor:c.border,borderRadius:6,color:c.foreground,backgroundColor:c.surface1,fontSize:uiSize(theme,13)}}/>{btn(busy?tr("正在另存…","Saving copy…"):tr("另存副本","Save a copy"),save,true,!valid)}</View>
   </>}
   {!!error&&<Text accessibilityLiveRegion="polite" style={{fontSize:uiSize(theme,12),color:"#a35c35"}}>{error}</Text>}
  </View>
 </View>;
}
