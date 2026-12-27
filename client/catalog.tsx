import {chatTabs} from "./passage";
import {workspaceLabel} from "./folder-order";
import {tr} from "./lang";
import {documentTarget} from "./reader-target";
import {uiSize} from "./visual";
import {anchorKey,anchors,mapShelf,locate} from "./locations";
import {Related} from "./related";
import {reviewKey,reviewList} from "./connections";
import React,{useState,useEffect} from "react";
import {View,Pressable,Text} from "react-native";
import {Bundles} from "./bundles";
import {pinKey,maxPins,shelf} from "./shelf";
import {usePaseo,useWorkspace,useWorkspaceLayout,type PluginScreenProps} from "@getpaseo/plugin/client";
import {Icon} from "@getpaseo/plugin/client/ui";
import {useCatalog} from "./use-catalog";
import {manualRecords} from "../shared/manual-copy";
import {records} from "./results";
import {FileMark} from "./file-mark";
import {handoffRefs} from "./launch";
import {LaunchTask} from "./launch-task";
import {palette} from "./visual";

type Props=Pick<PluginScreenProps,"host"|"theme"|"navigation">&{ids:string[];term:string;small:boolean;scoped?:boolean};
function Folder({id,active,choose,theme}:{id:string;active:boolean;choose:()=>void;theme:Props["theme"]}){
 const w=useWorkspace(id),v=palette(theme.colors);
 return <Pressable accessibilityRole="button" accessibilityState={{selected:active}} onPress={choose} style={{padding:10,backgroundColor:active?v.soft:"transparent",borderRadius:10,flexDirection:"row",gap:7,alignItems:"center",maxWidth:"100%"}}>
  <Icon name="Folder" color={v.emphasis} size={20}/><Text numberOfLines={1} style={{color:v.ink,flexShrink:1}}>{workspaceLabel(w)||tr("文件夹","Folders")}</Text>
 </Pressable>;
}
function fileDescription(path:string){
 const ext=path.split(".").pop()?.toLowerCase()??"";
 const labels:Record<string,string>={wps:tr("WPS 文字","WPS Writer"),et:tr("WPS 表格","WPS Sheets"),dps:tr("WPS 演示","WPS Presentation"),ofd:tr("OFD 版式文档","OFD document"),doc:tr("Word 文档","Word document"),xls:tr("Excel 表格","Excel workbook"),ppt:tr("PowerPoint 演示","PowerPoint presentation"),docx:tr("Word 文档","Word document"),xlsx:tr("Excel 表格","Excel workbook"),pptx:tr("PowerPoint 演示","PowerPoint presentation"),pdf:tr("PDF 文档","PDF"),md:tr("Markdown 文档","Markdown"),csv:tr("数据表格","CSV table"),txt:tr("纯文本","Plain text")};
 return (labels[ext]??(ext.toUpperCase()+tr(" 文件"," file")))+(["wps","et","dps","ofd","doc","ppt","xls"].includes(ext)?tr("  ·  只读预览","  · Read-only preview"):"");
}

export function Catalog(props:Props){
 const [id,choose]=useState("");
 const active=props.ids.includes(id)?id:props.ids[0];
 const [locked,lock]=useState(false);
 if(!active)return <Text style={{color:props.theme.colors.foregroundMuted}}>{tr("先打开一个工作文件夹。","Open a workspace first.")}</Text>;
 return <View style={{gap:14}}>
  {props.ids.length>1&&!locked&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
   {props.ids.map(k=><Folder key={k} id={k} active={k===active} theme={props.theme} choose={()=>choose(k)}/>)}
  </View>}
  <Files key={active} {...props} id={active} lock={lock}/>
 </View>;
}
function Files({id,host,navigation,theme,small,term,lock,scoped}:Props&{id:string;lock:(x:boolean)=>void}){
 const w=useWorkspace(id),layout=useWorkspaceLayout(id),c=theme.colors,v=palette(c);
 const dir=w?.hostId===host.id?w.directory:null;
 const {data,reload}=useCatalog(id,dir);
 const [selected,pick]=useState<string[]>([]),[filter,choose]=useState(0),[draft,edit]=useState(false),[limit,more]=useState(40);
 const [note,say]=useState("");
 const [busy,wait]=useState(false),api=usePaseo();
 const [detail,show]=useState("");
 const meta=w?.metadata??{},known=anchors(meta[anchorKey]),resolve=mapShelf(known,data);
 const saved=shelf(meta);
 const pins=saved.pins.map(resolve),groups=saved.groups.map(g=>({...g,items:g.items.map(resolve)}));
 const queue=reviewList(meta).map(resolve);
 function open(path:string){
  try{
   const visible=chatTabs(layout.get(),true).filter(t=>t.visible);
   const target=documentTarget(path);
   layout.open(visible.length===1&&path.endsWith(".docx")?{...target,params:{path,chat:visible[0].tabId}}:target,{placement:{type:"focused"}});navigation?.openWorkspace({workspaceId:id,serverId:host.id})}
  catch{say(tr("无法打开，请刷新资料库。","Cannot open. Refresh Library."))}
 }
 async function toggle(path:string){
  if(queue.length>=100&&!queue.includes(path)){say(tr("待处理列表已满。","Inbox full."));return}
  await save(reviewKey,queue.includes(path)?queue.filter(p=>p!==path):[path,...queue]);
 }
 async function save(key:string,value:string[]|{name:string;paths:string[]}|null){
  if(!w||!dir||busy)return false;
  wait(true);say("");
  try{
   const paths=Array.isArray(value)?value:value?.paths??[];
   const next=Object.fromEntries([...Object.entries(known),...paths.filter(p=>data?.ids[p]).map(p=>[p,data!.ids[p]])].slice(-400));
   await api.workspaces.ref(w.ref).setMetadata({[key]:value,[anchorKey]:next});
   return true;
  }catch{say(tr("保存失败，请检查连接后重试。","Save failed. Check your connection and retry."));return false}
  finally{wait(false)}
 }
 useEffect(()=>{if(data)pick(old=>old.map(p=>locate(data,p)).filter(p=>data.paths.includes(p)))},[data]);
 useEffect(()=>{lock(draft);return ()=>lock(false)},[draft]);
 if(!w||!dir)return <Text style={{color:c.foregroundMuted}}>{tr("当前文件夹不可用","Folder unavailable")}</Text>;
 const linked=records(w.metadata);
 const references=new Set([...saved.pins,...saved.groups.flatMap(g=>g.items),...reviewList(meta),...linked.flatMap(r=>[r.path,...(r.source?.inputs??[])])]);
 const moved=[...references].filter(p=>resolve(p)!==p);
 const ai=new Set(linked.filter(r=>r.origin==="writes").map(r=>locate(data,r.path)));
 const copies=new Set(manualRecords(w.metadata).map(r=>locate(data,r.path)));
 const kind=(p:string)=>copies.has(p)?2:ai.has(p)?1:0;
 const visible=(data?.paths??[]).filter(p=>p.toLocaleLowerCase().includes(term)&&(!filter||(filter===4?pins.includes(p):kind(p)===filter-1)));
 const titles=[tr("文件夹资料","Workspace files"),tr("助手生成","Generated"),tr("人工另存","Saved copy")];
 return <View style={{backgroundColor:c.surface0,borderWidth:1,borderColor:v.line,borderRadius:17,overflow:"hidden"}}>
  <View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:10,padding:17,backgroundColor:v.canvas}}>
    <Icon name="Folder" size={18} color={v.emphasis}/>
    <Text style={{color:v.ink,fontWeight:"600",fontSize:uiSize(theme,15),flexShrink:1}} numberOfLines={1}>{scoped?tr("资料","References"):workspaceLabel(w)}</Text>
    <Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,13)}}>{data?visible.length+tr(" 份"," files"):""}</Text>
    <View style={{flexGrow:1}}/>
    {!draft&&data&&selected.length>0&&<>
     <Pressable accessibilityRole="button" onPress={()=>pick([])}><Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{tr("清空选择","Clear selection")}</Text></Pressable>
     <Pressable accessibilityRole="button" onPress={()=>edit(true)} style={{backgroundColor:v.accent,paddingVertical:9,paddingHorizontal:15,borderRadius:10}}>
      <Text style={{color:v.onAccent}}>{tr("交给助手 (","Send to agent (")}{selected.length})</Text>
     </Pressable>
    </>}
    {!draft&&<Pressable accessibilityRole="button" accessibilityLabel={tr("刷新资料库","Refresh library")} onPress={reload} style={{minHeight:44,minWidth:44,alignItems:"center",justifyContent:"center"}}><Icon name="RefreshCw" size={20} color={c.foregroundMuted}/></Pressable>}
  </View>
  {draft?<View style={{padding:16,gap:10}}>
   <Pressable accessibilityRole="button" onPress={()=>edit(false)}><Text style={{color:v.emphasis}}>{tr("返回资料库","Back to library")}</Text></Pressable>
   <LaunchTask {...{host,theme,navigation}} compact={small} spaces={[w.ref]} lockedWorkspace={{id,directory:dir}} initialRefs={handoffRefs(selected)}/>
  </View>:<>
   {data&&moved.length>0&&<Text style={{fontSize:uiSize(theme,13),color:v.emphasis,paddingHorizontal:18,paddingVertical:10}}>{tr("已找到移动过的文件 ·","Moved files found ·")}{moved.length} {tr("份","files")}</Text>}
   {data&&<Bundles {...{theme,groups,selected,busy,save}} available={data.paths} select={paths=>{choose(0);pick(paths);more(500);say("")}}/>}
   <View style={{flexDirection:"row",gap:6,flexWrap:"wrap",paddingHorizontal:16,paddingVertical:12}}>
   {[tr("全部","All"),tr("我的收藏","Favorites"),...titles].map((label,index)=>({label,i:[0,4,1,2,3][index]})).map(({label,i})=><Pressable key={label} accessibilityRole="button" accessibilityState={{selected:filter===i}} onPress={()=>choose(i)} style={{minHeight:44,justifyContent:"center",paddingHorizontal:12,paddingVertical:8,borderRadius:18,backgroundColor:filter===i?v.soft:"transparent"}}>
     <Text style={{fontSize:uiSize(theme,13),fontWeight:filter===i?"600":"400",color:filter===i?v.emphasis:c.foregroundMuted}}>{label}</Text>
   </Pressable>)}
   </View>
   {(note||data?.partial||!visible.length||selected.length>=8)&&<Text style={{color:c.foregroundMuted,padding:14}}>{note||(data===null?tr("暂时无法读取，请刷新。","Cannot read. Refresh to retry."):!data?tr("正在读取文件列表…","Loading files…"):data.partial?tr("仅列出部分文件，最多显示 500 份。","Partial list · Up to 500 files"):selected.length>=8?tr("一次可选择 8 份文件。","Select up to 8 files."):filter===4&&!pins.length?tr("点击文件右侧的书签，即可收藏常用资料。","Use the bookmark next to a file to save it to Favorites."):tr("没有符合条件的文件。","No matching files"))}</Text>}
   {visible.slice(0,limit).map(path=>{
    const pinned=pins.includes(path),on=selected.includes(path),title=titles[kind(path)],i=path.lastIndexOf("/");
    return <View key={path}><View style={{flexDirection:"row",alignItems:"center",paddingHorizontal:small?5:16,paddingVertical:10,gap:small?2:8,borderTopWidth:1,borderColor:v.line,backgroundColor:on?v.soft:"transparent"}}>
     <Pressable accessibilityRole="checkbox" accessibilityLabel={tr("选择资料 ","Select file ")+path} accessibilityState={{checked:on}} disabled={!on&&selected.length>=8} onPress={()=>pick(on?selected.filter(p=>p!==path):[...selected,path])} style={{minHeight:44,minWidth:44,alignItems:"center",justifyContent:"center"}}>
      <Icon name={on?"SquareCheck":"Square"} size={18} color={on?v.emphasis:c.foregroundMuted}/>
     </Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={tr("打开资料 ","Open file ")+path} style={{flex:1,flexDirection:"row",alignItems:"center",gap:13}} onPress={()=>open(path)}>
      <FileMark path={path} theme={theme}/>
      <View style={{flex:1,gap:6}}><Text numberOfLines={2} style={{color:v.ink,fontWeight:"600",fontSize:uiSize(theme,15)}}>{path.slice(i+1)}</Text>
       <Text numberOfLines={1} style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{(small?title+"  ·  ":"")+(i<0?fileDescription(path):path.slice(0,i))}</Text>
      </View>
      {!small&&<Text style={{color:kind(path)?v.emphasis:c.foregroundMuted,fontSize:uiSize(theme,13)}}>{title}</Text>}
     </Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={tr("资料关联 ","Related files ")+path} accessibilityState={{expanded:detail===path}} onPress={()=>show(detail===path?"":path)} style={{padding:12,borderRadius:8,backgroundColor:detail===path?v.soft:"transparent"}}>
      <Icon name={queue.includes(path)?"Clock3":"Link2"} size={20} color={detail===path||queue.includes(path)?v.emphasis:c.foregroundMuted}/>
     </Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={(pinned?tr("取消收藏 ","Remove favorite "):tr("收藏 ","Favorite "))+path} disabled={busy} onPress={()=>{
       if(!pinned&&pins.length>=maxPins){say(tr("最多收藏 50 份文件。","Save up to 50 favorites."));return}
       void save(pinKey,pinned?pins.filter(p=>p!==path):[path,...pins]);
     }} style={{padding:12,borderRadius:8,backgroundColor:pinned?v.soft:"transparent"}}>
      <Icon name={pinned?"BookmarkCheck":"Bookmark"} size={17} color={pinned?v.emphasis:c.foregroundMuted}/>
     </Pressable>
    </View>
    {detail===path&&data&&<Related {...{theme,host,navigation,meta,data,path,open}} workspace={id} queued={queue.includes(path)} toggle={()=>void toggle(path)}/>}
    </View>;
   })}
   {visible.length>limit&&<Pressable accessibilityRole="button" onPress={()=>more(limit+40)} style={{padding:18}}><Text style={{color:v.emphasis}}>{tr("显示更多","Show more")}</Text></Pressable>}
  </>}
 </View>;
}
