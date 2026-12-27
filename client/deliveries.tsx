import {place,sampleLabel} from "./lang";
import {tr} from "./lang";
import React,{useState,useEffect,useRef} from "react";
import {Pressable,Text,View} from "react-native";
import {Icon,Modal,TextInput} from "@getpaseo/plugin/client/ui";
import {useRpc,useWorkspace,useWorkspaceLayout,usePaseo,type PluginScreenProps} from "@getpaseo/plugin/client";
import {inspectRpc} from "../shared/archive";
import {changedFiles,reviewRpc,reviewLabel as rawLabel,type Report} from "../shared/review";
import {readablePath} from "../shared/work-read";
import {useCatalog} from "./use-catalog";
import {documentTarget} from "./reader-target";
import {uiSize,palette,leading} from "./visual";
import {locate} from "./locations";
import {deliveryKey,deliveries} from "../shared/deliveries";
import {LaunchTask} from "./launch-task";
import {handoffRefs} from "./launch";
import {records} from "./result-records";
import {manualRecords} from "../shared/manual-copy";

type Props=Pick<PluginScreenProps,"theme"|"host"|"navigation">&{folder:string;term:string;related?:Set<string>};
type Row=ReturnType<typeof deliveries>[number]&{current:string};
export function Deliveries({folder,theme,host,navigation,term,related}:Props){
 const w=useWorkspace(folder),api=usePaseo(),layout=useWorkspaceLayout(folder),run=useRpc(reviewRpc);
 const stat=useRpc(inspectRpc);
 const {data,reload}=useCatalog(folder,w?.hostId===host.id?w.directory:null);
 const [query,search]=useState(""),[show,toggle]=useState(false),[busy,wait]=useState(false),[msg,say]=useState("");
 const [checks,set]=useState(new Map<string,Report>());
 const [preview,view]=useState<{path:string;file:Report}>();
 const [draft,start]=useState<{path:string;version:string;text:string;dir:string}>();
 const [menu,setMenu]=useState<{path?:string}>();
 const [removal,confirmRemoval]=useState("");
 const [limit,more]=useState(5),[filter,only]=useState(false);
 const lock=useRef(false),live=useRef(true),generation=useRef(0);
 const latest=useRef(checks);latest.current=checks;
 const rows=deliveries(w?.metadata??{}).filter(r=>!related||related.has(r.path)).map(r=>({...r,current:locate(data,r.path)}));
 const signature=JSON.stringify([folder,w?.directory,rows.map(r=>[r.path,r.current,r.at])]);
 useEffect(()=>{live.current=true;return ()=>{live.current=false}},[]);
 useEffect(()=>{
  if(!w||!rows.length||!data)return;
  let cancel=false,active=false,offset=0;
  async function refresh(initial=false){
   if(active||cancel||lock.current||(!initial&&documentHidden()))return;
   const id=generation.current;
   const valid=()=>!cancel&&!lock.current&&id===generation.current;
   active=true;
   try{
    const count=initial?rows.length:Math.min(8,rows.length);
    const batch=Array.from({length:count},(_,i)=>rows[(offset+i)%rows.length].current);
    offset=(offset+count)%rows.length;
    let paths=[...new Set(batch)];
    if(!initial){
     const baseline=new Map<string,string>(),after=[];
     for(const path of paths){
      if(!valid())return;
      const old=latest.current.get(path);
      if(old?.stamp)baseline.set(path,old.stamp);
      const info=await stat({workspace:folder,path}).catch(()=>null);
      after.push({path,revision:info?.stamp??info?.status??"busy",changedMs:Number(info?.stamp?.split(":")[1])||0});
     }
     paths=changedFiles(after,baseline).map(x=>x.path);
    }
    for(const path of paths){
     if(!valid())return;
     const file:Report=await run({workspace:folder,path,op:"check"}).catch(()=>({status:"busy" as const}));
     if(!valid())return;
     set(last=>new Map(last).set(path,file));
     view(previous=>previous?.path===path&&file.version!==previous.file.version?undefined:previous);
    }
   }finally{active=false}
  }
  function documentHidden(){return typeof document!=="undefined"&&document.visibilityState==="hidden"}
  void refresh(true);
  const timer=setInterval(()=>void refresh(),12000);
  return ()=>{cancel=true;clearInterval(timer)};
 },[signature,!!data]);
 if(!w||w.hostId!==host.id)return null;
 const space=w;
 const selected=new Set(rows.map(r=>r.current));
 const recent=new Set([...records(w.metadata).filter(r=>r.origin==="writes"),...manualRecords(w.metadata)].map(r=>locate(data,r.path)));
 const choices=data?.paths.filter(path=>(!related||related.has(path))&&readablePath.safeParse(path).success&&!selected.has(path)&&path.toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>Number(recent.has(b))-Number(recent.has(a)))??[];
 const c=theme.colors,v=palette(c),style={fontSize:uiSize(theme,15),lineHeight:leading(theme,23),color:c.foreground};
 const bar={flexDirection:"row" as const,flexWrap:"wrap" as const,alignItems:"center" as const,gap:8};
 const button=(title:string,fn:()=>void,label=title,primary=false)=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={fn} style={{maxWidth:"100%",minHeight:42,justifyContent:"center",backgroundColor:primary?v.accent:c.surface1,borderRadius:8,paddingHorizontal:12,paddingVertical:7,opacity:busy?.6:1}}><Text style={{...style,color:primary?v.onAccent:v.emphasis}}>{title}</Text></Pressable>;
 async function act(fn:()=>Promise<void>){
  if(lock.current)return;
  generation.current++;lock.current=true;wait(true);say("");
  try{await fn()}catch{say(tr("未能完成，请检查连接后重试。","Check the connection and try again."))}finally{wait(false);lock.current=false}
 }
 async function save(path:string,file:Report){
  if(!file.receipt||!file.stamp||!live.current)return;
  const handle=api.workspaces.ref(space.ref);
  const fresh=await handle.refresh();
  if(fresh?.workspaceDirectory!==space.directory)throw Error(tr("工作区已变化","Workspace changed"));
  await handle.setMetadata({[deliveryKey(path)]:{path,stamp:file.stamp,at:file.receipt.at,review:file.receipt}});
 }
 function collect(path:string){
  void act(async()=>{
   const file=await run({workspace:folder,path,op:"collect"});
   if(!file.receipt){say(reviewLabel(file)+tr("，未收录。",". Not tracked."));return}
   await save(path,file);
   set(last=>new Map(last).set(path,file));toggle(false);search("");say(tr("已收录，并在主机保存了对比版本。","Tracked. Comparison copy saved on host."));
  });
 }
 function inspect(row:Row,op:"preview"|"approve"|"revise",expected?:string){
  void act(async()=>{
   const file=await run({workspace:folder,path:row.current,op,expected,baseline:row.review?.baseline});
   set(last=>new Map(last).set(row.current,file));view(undefined);more(5);
   if(file.status!=="ready"){say(reviewLabel(file));return}
   if(op==="preview"){view({path:row.current,file});return}
   await save(row.path,file);
   say(op==="approve"?tr("已确认当前版本，原文件未改动。","Current version approved. Original unchanged."):tr("已标记为需修改，可继续处理。","Marked for revision. Continue when ready."));
  });
 }
 function check(){
  void act(async()=>{
   view(undefined);reload();
   const next=new Map<string,Report>();
   for(const row of rows){
    if(!live.current)return;
    const file=await run({workspace:folder,path:row.current,op:"check"}).catch(()=>({status:"busy" as const}));
    next.set(row.current,file);
   }
   set(next);say(tr("已核对 ","Checked ")+rows.length+tr(" 份文件"," files"));
  });
 }
 function open(path:string){
  try{layout.open(documentTarget(path),{placement:{type:"focused"}});navigation?.openWorkspace({workspaceId:folder,serverId:host.id})}catch{say(tr("无法打开，请核对文件。","Cannot open. Check the file."))}
 }
 const priority=(r:Row)=>{
  const file=checks.get(r.current);
  return file?.status==="ready"&&r.review?.version===file.version&&r.review?.decision==="approved"?1:0;
 };
 const shown=rows.filter(r=>r.current.toLowerCase().includes(term)&&(!filter||!priority(r))).sort((a,b)=>priority(a)-priority(b));
 const options=(label:string,path?:string)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{expanded:!!menu&&menu.path===path}}
    disabled={busy} onPress={()=>{confirmRemoval("");setMenu({path})}}
    style={({pressed})=>({minHeight:44,minWidth:44,justifyContent:"center",alignItems:"center",borderRadius:8,backgroundColor:pressed?c.surface2:"transparent"})}>
   <Icon name={path?"Ellipsis":"SlidersHorizontal"} size={path?20:17} color={c.foreground}/>
 </Pressable>;
 const close=()=>setMenu(undefined);
 return <View style={{gap:16,marginBottom:24,paddingTop:related?22:12,borderTopWidth:related?1:0,borderColor:v.line}}>
  <View style={{...bar,justifyContent:"space-between"}}>
   <Text accessibilityRole="header" style={{...style,fontSize:uiSize(theme,18),lineHeight:leading(theme,26),color:v.ink,fontWeight:"600"}}>{tr("成果审阅","Review deliverables")} · {rows.length}</Text>
   <View style={bar}>
    {filter&&button(tr("显示全部","Show all"),()=>only(false))}
    {(!related||!rows.length||show)&&button(show?tr("收起文件","Hide files"):tr("收录文件","Track file"),()=>{if(!show)reload();toggle(!show);say("")})}
    {!!rows.length&&options(tr("审阅选项","Review options"))}
   </View>
  </View>
  {menu&&!menu.path&&<Modal open title={tr("审阅选项","Review options")} onOpenChange={value=>{if(!value)close()}}>
   <Modal.Content>
    {related&&!show&&button(tr("收录文件","Track file"),()=>{close();reload();toggle(true);say("")})}
    {button(tr("核对文件","Check files"),()=>{close();check()})}
    {button(filter?tr("显示全部","Show all"):tr("只看待处理","Pending only"),()=>{close();only(!filter)})}
   </Modal.Content>
  </Modal>}
  {!show&&choices.some(path=>recent.has(path))&&<View style={bar}>
   <Text style={style}>{tr("从任务记录收录并保存对比版本","Track task outputs and save a comparison copy")}</Text>
   {choices.filter(path=>recent.has(path)&&path.toLowerCase().includes(term)).slice(0,3).map(path=>button(path,()=>collect(path),tr("收录 ","Track ")+path))}
  </View>}
  {show&&<>
   <Text style={style}>{tr("收录时在主机保存对比版本。任务生成的文件优先列出。","Tracking saves a copy on the host. Task outputs appear first.")}</Text>
   <TextInput accessibilityLabel={tr("筛选可收录文件","Filter available files")} value={query} onChangeText={search} placeholder={tr("按文件名筛选","Filter by name")} placeholderTextColor={c.foregroundMuted} style={{...style,minHeight:44,padding:10,backgroundColor:c.surface0}}/>
   {choices.slice(0,10).map(path=>button((recent.has(path)?tr("任务文件 · ","Task output · "):"")+path,()=>collect(path),tr("收录 ","Track ")+path))}
   <Text style={style}>{!data?data===null?tr("无法读取目录","Cannot read directory"):tr("正在读取…","Loading…"):!choices.length?tr("没有匹配的文件","No matching files"):choices.length>10?tr("仅显示前 10 份，可输入文件名筛选","First 10 files shown. Filter by name."):tr("选择文件即可收录","Select a file to track")}</Text>
  </>}
  {!!msg&&<Text accessibilityLiveRegion="polite" style={style}>{msg}</Text>}
  {!rows.length&&!show&&<Text style={{...style,color:v.muted}}>{tr("收录文件后，可以在这里比较修订并确认版本。","Track a file to compare revisions and approve a version.")}</Text>}
  {!!term&&!filter&&!!rows.length&&!shown.length&&<Text style={style}>{tr("没有匹配的成果","No matching deliverables")}</Text>}
  {filter&&!shown.length&&<Text style={style}>{tr("没有匹配的待处理文件","No pending files")}</Text>}
  {shown.map(r=>{
   const path=r.current,file=checks.get(path),p=preview?.path===path?preview.file:null;
   return <View key={r.path} style={{gap:20,paddingVertical:18,borderTopWidth:1,borderColor:v.line}}>
    <View style={{...bar,gap:14}}>
     <View style={{flexGrow:1,flexShrink:1,flexBasis:260,gap:4}}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("打开成果 ","Open output ")+path} disabled={file?.status!=="ready"} onPress={()=>open(path)} style={{...bar,flexWrap:"nowrap",minHeight:40}}>
       <Icon name="FileText" size={18} color={v.muted}/>
       <Text style={{...style,flexShrink:1,fontWeight:"600",fontSize:uiSize(theme,16)}}>{path}</Text>
       {file?.status==="ready"&&<Icon name="ArrowUpRight" size={15} color={v.muted}/>}
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={{...style,fontSize:uiSize(theme,13),color:v.muted}}>{reviewLabel(file,r.review)}{r.review?" · "+new Date(r.review.at).toLocaleString(tr("zh-CN","en-US")):""}</Text>
     </View>
     <View style={bar}>
      {button(p?tr("收起对比","Hide comparison"):tr("对比与审阅","Compare and review"),()=>{confirmRemoval("");p?view(undefined):inspect(r,"preview")},p?tr("收起对比","Hide comparison"):tr("审阅 ","Review ")+path,!p&&!priority(r))}
      {options(tr("更多操作 ","More actions ")+path,path)}
     </View>
    </View>
    {menu?.path===path&&<Modal open title={tr("文件操作","File actions")} onOpenChange={value=>{if(!value)close()}}>
     <Modal.Content>
     <Text selectable style={style}>{path}</Text>
     {file?.status==="ready"&&button(tr("打开原件","Open original"),()=>{close();open(path)})}
     {file?.version&&file.status==="ready"&&button(tr("继续处理","Continue"),()=>{
       close();
       if(draft){say(tr("请先关闭当前草稿。","Close the current draft first."));return}
       start({path,dir:space.directory!,version:file.version!,text:tr("请先检查所选文件，保留原件，将修改结果另存为新文件。\n修改要求：","Check the selected file first. Keep the original and save edits as a separate copy. Requested changes:")});
      },tr("继续处理 ","Continue ")+path)}
     {removal!==path&&button(tr("移出","Remove"),()=>confirmRemoval(path),tr("移出 ","Remove ")+path)}
    {removal===path&&<View style={bar}>
     <Text style={style}>{tr("移出后保留原件和历史版本。","The original and version history will be kept.")}</Text>
     {button(tr("取消","Cancel"),()=>{confirmRemoval("");close()})}
     {button(tr("确认移出","Confirm removal"),()=>void act(async()=>{close();await api.workspaces.ref(space.ref).setMetadata({[deliveryKey(r.path)]:null});confirmRemoval("");view(undefined);say(tr("已移出，原件和历史版本保留。","Removed. Original and history preserved."))}))}
    </View>}
    </Modal.Content></Modal>}
    {p&&<View style={{gap:20}}>
     <Text style={{...style,fontWeight:"600"}}>{p.expired?tr("对比副本已过期，请核对原件","Comparison expired. Check the original."):p.changes?tr("与上次确认或收录时相比 · ","Since last review · ")+p.changes.length+tr(" 处差异",p.changes.length===1?" change":" changes"):r.review?tr("与对比版本内容一致","Same content as the saved version"):tr("首次审阅 · 当前内容","First review · Current content")}</Text>
     {p.changes?.slice(0,limit).map((x,i)=><View key={i} style={{gap:15,padding:18,borderRadius:8,backgroundColor:c.surface1}}>
      <Text style={{...style,fontWeight:"600"}}>{place(x.after?.location??x.before?.location??"")} · {x.before?x.after?tr("修改","Edited"):tr("删除","Deleted"):tr("新增","Added")}</Text>
      {x.before&&<Text selectable style={{...style,borderLeftWidth:3,paddingLeft:10,borderColor:c.statusDanger}}>{tr("原文","Before")} · {x.before.text}</Text>}
      {x.after&&<Text selectable style={{...style,borderLeftWidth:3,paddingLeft:10,borderColor:c.statusSuccess}}>{tr("现文","After")} · {x.after.text}</Text>}
     </View>)}
     {(p.changes?.length??0)>limit&&button(tr("查看更多差异","More changes"),()=>more(limit+5))}
     {p.changes?.length===0&&<Text style={style}>{tr("文件字节已改变，未发现可展示的正文差异。","File bytes changed. No visible text differences.")}</Text>}
     {!p.changes?.length&&p.sample?.map((s,i)=><Text key={i} selectable style={style}>{sampleLabel(s)}</Text>)}
     <Text style={{...style,color:v.muted,fontSize:uiSize(theme,13)}}>{p.partial?tr("仅展示部分差异，","Partial comparison. "):""}{tr("摘要和正文对比不涵盖图片、批注或版式。请打开原件核实。确认后保存当前版本作为下次对比依据。","Open the original to check images, comments and layout. Approval saves this version for future comparisons.")}</Text>
     <View style={bar}>{button(tr("确认此版本","Approve version"),()=>inspect(r,"approve",p.version),tr("确认此版本","Approve version"),true)}{button(tr("需要修改","Request changes"),()=>inspect(r,"revise",p.version))}</View>
    </View>}
   </View>;
  })}
  {draft&&<View style={{gap:8}}>
   <View style={bar}><Text style={style}>{tr("新任务草稿","New task draft")} · {draft.path}</Text>{button(tr("关闭草稿","Close draft"),()=>start(undefined))}</View>
   <LaunchTask compact theme={theme} navigation={navigation} host={host} spaces={[space.ref]} lockedWorkspace={{id:folder,directory:draft.dir}} initialRefs={handoffRefs([draft.path])} continuation={draft}/>
  </View>}
 </View>;
}

function reviewLabel(...args:Parameters<typeof rawLabel>){
 const label=rawLabel(...args);
 const englishLabels:Record<string,string>={"待核对": "Unchecked", "文件未找到": "Missing file", "不可访问": "Access denied", "超过 5 MiB": "Over 5 MiB", "无法解析文件": "Cannot parse file", "文件已变化，请重新核对": "File changed. Check again.", "暂时无法核对": "Cannot verify yet", "未建立对比版本": "No baseline", "内容已变更 · 待复核": "Changed · Review needed", "已确认此版本": "Approved", "需修改": "Needs revision", "待审阅": "Pending review"};
 return tr(label,englishLabels[label]??label);
}
