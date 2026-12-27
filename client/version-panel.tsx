import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import {MergeReview} from "./merge-review";
import {ChangeView} from "./change-view";
import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import {useRpc,useWorkspace,useAgent,type PluginScreenProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {revisionChains} from "../shared/lineage";
import {versionDiffRpc} from "../shared/version-diff";
import {palette} from "./visual";

type Chain=ReturnType<typeof revisionChains>[number];
type Theme=PluginScreenProps["theme"];
type Props={workspace:string;theme:Theme;chain:Chain;open:(path:string)=>void;compact?:boolean;inline?:()=>void};
const label=(entry:Chain[number])=>entry.kind==="merge"?tr("人工合并","Manual merge"):entry.kind==="manual"?tr("人工修订","Manual revision"):entry.parent?tr("助手修订","Agent revision"):tr("助手生成","Generated");

export function VersionPanel(props:Props){
 return <Compare key={JSON.stringify([props.workspace,props.chain.map(r=>[r.field,r.sha256])])} {...props}/>;
}
function Compare({workspace,theme,chain,open,compact,inline}:Props){
 const c=theme.colors,v=palette(c),last=chain.length-1,current=chain[last];
 const diff=useRpc(versionDiffRpc);
 const [result,set]=useState<Awaited<ReturnType<typeof diff>>>();
 const [index,select]=useState(last-1),[visible,show]=useState(false),[busy,wait]=useState(false),[error,fail]=useState(false),[page,go]=useState(0);
 const [review,start]=useState(false);
 const before=chain[index];
 const canReview=current.kind==="agent"&&index===last-1&&/\.(docx|xlsx|pptx)$/.test(current.path)&&result&&!result.partial&&!!result.changes.length;
 if(review&&canReview)return <MergeReview {...{workspace,theme,open,before,current}} changes={result.changes} close={()=>start(false)}/>;
 const change=result?.changes[page];
 const muted={color:c.foregroundMuted,fontSize:uiSize(theme,12),lineHeight:leading(theme,18)};
 async function load(i:number){
   if(busy)return;
   show(true);select(i);go(0);wait(true);fail(false);set(undefined);
   const file=(r:Chain[number])=>({path:r.path,version:r.sha256});
   try{set(await diff({workspace,before:file(chain[i]),after:file(current)}))}
   catch{fail(true)}finally{wait(false)}
 }
 const button=(title:string,onPress:()=>void,active=false,disabled=false)=>
   <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={{paddingHorizontal:9,paddingVertical:8,borderRadius:7,backgroundColor:active?v.soft:"transparent",opacity:disabled?.45:1}}>
    <Text style={{fontSize:uiSize(theme,13),fontWeight:active?"600":"400",color:active?v.emphasis:c.foreground}}>{title}</Text>
   </Pressable>;
 const row={flexDirection:"row" as const,alignItems:"center" as const,flexWrap:"wrap" as const,gap:5};
 return <View style={{gap:9,borderTopWidth:1,borderColor:v.line,paddingTop:8}}>
  <View style={row}>
   <Icon name="History" size={15} color={v.emphasis}/>
   <Text style={{...muted,flexGrow:1}}>{tr("第","v")}{last+1} {tr("版 ·","·")} {label(current)}</Text>
   {button(visible?tr("收起对比","Hide comparison"):tr("查看改动","View changes"),()=>visible?show(false):load(last-1),true,busy)}
  </View>
  {(!compact||visible)&&<View style={{gap:4}}>
   {[...chain].reverse().map((r,j)=>{
    const i=last-j;
    return <View key={r.field} style={row}>
     <Pressable accessibilityRole="button" accessibilityLabel={tr("打开版本 ","Open version ")+r.path} onPress={()=>open(r.path)}
       style={{flexDirection:"row",alignItems:"center",flex:1,gap:9,paddingVertical:6}}>
       <Text style={{fontSize:uiSize(theme,12),fontWeight:"600",color:j?c.foregroundMuted:v.emphasis}}>{tr("第","v")}{i+1} {tr("版","version")}</Text>
       <View style={{flex:1,gap:2}}>
        <Text numberOfLines={2} style={{fontSize:uiSize(theme,13),color:c.foreground,fontWeight:j?"400":"600"}}>{r.path}</Text>
        <Text style={muted}>{label(r)} · {new Date(r.at).toLocaleString(tr("zh-CN","en-US"),{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false})}</Text>
       </View>
     </Pressable>
     {i<last?button(visible&&index===i?tr("对比基准","Baseline"):tr("与此版对比","Compare with this"),()=>load(i),visible&&index===i,busy):<Text style={{...muted,color:v.emphasis}}>{tr("本版","This version")}</Text>}
    </View>
   })}
   <Text style={muted}>{tr("点文件名打开当前内容。对比时会核对保存记录。","Click a file to open current content. Comparisons verify saved records.")}</Text>
  </View>}
  {visible&&<>
   {busy&&<Text style={muted}>{tr("正在核对两份文件…","Verifying both files…")}</Text>}
   {error&&<View style={row}><Text style={{...muted,flex:1}}>{tr("无法核对这两版。文件可能已变化、移走或暂时无法读取。","Files changed, moved or unavailable. Cannot verify versions.")}</Text>{button(tr("重新核对","Check again"),()=>load(index),true)}</View>}
   {result&&<>
    <View style={row}>
     <Text style={{fontSize:uiSize(theme,14),fontWeight:"600",color:v.ink,flexGrow:1}}>{tr("第","v")}{index+1} {tr("版 → 第","→ v")}{last+1} {tr("版","version")}{change?"　"+(page+1)+" / "+result.changes.length:""}</Text>
     {result.changes.length>1&&<>{button(tr("上一处","Previous"),()=>go(page-1),false,!page)}{button(tr("下一处","Next"),()=>go(page+1),true,page>=result.changes.length-1)}</>}
    </View>
    {change?<ChangeView markdown={/\.md$/i.test(current.path)} {...{change,theme}}/>:
      <Text style={{fontSize:uiSize(theme,14),color:v.ink}}>{result.identical?tr("两份文件完全相同。","Files are identical."):tr("已读取的内容中没有发现文字变化。","No text changes found in extracted content.")}</Text>}
    {canReview&&<View style={row}>
      <Text style={{...muted,flexGrow:1}}>{tr("选择要保留的改动，另存为新文件","Select edits to keep and save a new file")}</Text>
      {button(tr("逐项审阅","Review edits"),inline??(()=>start(true)),true)}
    </View>}
    <Text style={muted}>{result.partial?tr("仅展示部分内容，最多 60 处。","Partial results · Up to 60 changes"):""}{tr("仅对比可提取内容，排版和图片请打开文件核对。","Extracted content only. Open files to check layout and images.")}</Text>
   </>}
  </>}
 </View>;
}

export function DocumentVersions({workspace,path,theme,host,navigation,open,inline}:Pick<Props,"workspace"|"theme"|"open"|"inline">&Pick<PluginScreenProps,"host"|"navigation">&{path:string}){
 const w=useWorkspace(workspace);
 const matches=w?.hostId===host.id?revisionChains(w.metadata).filter(c=>c[c.length-1].path===path):[];
 if(matches.length!==1||!w)return null;
 const chain=matches[0];
 const source=[...chain].reverse().find(r=>r.kind==="agent");
 const agent=source?(w.metadata[source.field] as {agent:string}).agent:null;
 return <View style={{paddingHorizontal:12,paddingBottom:6}}>
   {agent&&<Origin agent={agent} {...{workspace,theme,host,navigation}}/>}
   <VersionPanel {...{workspace,chain,theme,open,inline}} compact/>
 </View>
}
function Origin({agent,workspace,host,theme,navigation}:Pick<PluginScreenProps,"theme"|"host"|"navigation">&{workspace:string;agent:string}){
 const a=useAgent(agent);
 if(!navigation||a?.workspaceId!==workspace||a.hostId!==host.id||a.status==="closed")return null;
 return <Pressable accessibilityRole="button" onPress={()=>navigation.openAgent({agentId:agent,serverId:host.id})} style={{paddingVertical:9}}>
  <Text numberOfLines={1} style={{color:palette(theme.colors).emphasis,fontSize:uiSize(theme,13)}}>{tr("返回来源对话","Back to source chat")}{a.title||tr("打开对话","Open chat")} →</Text>
 </Pressable>;
}
