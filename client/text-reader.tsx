import React,{useEffect,useMemo,useRef,useState} from "react";
import {Pressable,ScrollView,Text,View} from "react-native";
import {Markdown,Icon} from "@getpaseo/plugin/client/ui";
import {useWorkspace,useAgent,useWorkspaceLayout,useComposers,type PluginFile,type PluginWorkspacePanelProps} from "@getpaseo/plugin/client";
import {signature} from "../shared/anchor";
import {excerpt,sourceId} from "../shared/excerpt";
import {Backups} from "./protection-panel";
import {attachmentKey,addQuote,draftId} from "./drafts";
import {chatTabs,listen,locateParagraph,rememberPassage} from "./passage";
import {english,tr} from "./lang";

type Props=PluginWorkspacePanelProps<{path:string;lineStart?:number}>&{file:PluginFile;path:string};
export function TextReader(props:Props){
 const {host,workspaceId,tab,theme,file,path,openScreen}=props;
 const w=useWorkspace(workspaceId),layout=useWorkspaceLayout(workspaceId);
 const tabs=useWorkspaceLayout(workspaceId,s=>s.tabs),panes=useWorkspaceLayout(workspaceId,s=>s.panes);
 const chats=useMemo(()=>chatTabs(layout.get(),true),[tabs,panes,layout]);
 const [origin,back]=useState("");
 const previous=chats.find(t=>t.tabId===origin);
 const [selected,pick]=useState(""),[choosing,choose]=useState(false);
 const visible=chats.filter(t=>t.visible);
 const chat=chats.find(t=>t.tabId===selected)??(visible.length===1?visible[0]:chats.length===1?chats[0]:undefined);
 const agentId=chat?.id??"";
 const agent=useAgent(agentId),composers=useComposers(agentId?{agentId}:{focused:true});
 const [body,set]=useState<string>(),[error,fail]=useState(false),[versions,show]=useState(false);
 const [notice,say]=useState(""),[quote,select]=useState<{text:string;index:number}>();
 const root=useRef<View>(null);
 const [mark,highlight]=useState(-1);
 const c=theme.colors;
 useEffect(()=>{
   let live=true,sequence=0;
   const read=async()=>{
     const ticket=++sequence;
     try{
       const bytes=await file.readBytes();
       if(!live||ticket!==sequence)return;
       const value=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
       set(value);select(undefined);fail(false);highlight(-1);
     }catch{if(live&&ticket===sequence){fail(true);set(undefined);select(undefined)}}
   };
   void read();
   const stop=file.watch(()=>void read());
   return ()=>{live=false;stop()};
 },[file]);
 // Keep Markdown lists, tables and fenced code together. Use source line numbers for search.
 const blocks=useMemo(()=>{
   const rows:{line:number;text:string}[]=[];
   let fence="",boundary=true;
   for(const [i,text] of (body??"").split(/\r?\n/).entries()){
     const delimiter=text.trimStart().match(/^(`{3,}|~{3,})/)?.[1];
     if(!fence&&!text.trim()){boundary=true;continue}
     if(boundary||(!fence&&/^#{1,6}\s/.test(text)))rows.push({line:i+1,text});
     else rows[rows.length-1].text+="\n"+text;
     boundary=false;
     if(delimiter)fence=!fence?delimiter:delimiter.startsWith(fence)?"":fence;
   }
   return rows;
 },[body]);
 function reveal(index:number){
   highlight(index);
   say(index<0?tr("原文已变化，无法准确定位。","Source changed. Unable to locate this passage."):"");
   if(index>=0)requestAnimationFrame(()=> (root.current as unknown as HTMLElement)?.querySelector?.('[data-testid="folio-block-'+index+'"]')?.scrollIntoView({block:"center"}));
 }
 useEffect(()=>{
   if(body===undefined||versions)return;
   const line=props.params.lineStart;
   if(line)reveal(blocks.reduce((n,b,i)=>b.line<=line?i:n,-1));
   return listen(JSON.stringify([host.id,workspaceId,tab.id]),p=>{
     if(p.path!==path)return;
     back(p.originTab??"");pick("");choose(false);
     reveal(locateParagraph(blocks.map(b=>signature(b.text)),p.index,p.signature||signature(p.paragraph)));
   });
 },[blocks,versions,props.revision,body]);
 useEffect(()=>{
   const node=root.current as unknown as HTMLElement;
   if(!node?.ownerDocument)return;
   function capture(){
     const s=node.ownerDocument.getSelection();
     if(!s?.rangeCount||!node.contains(s.anchorNode)||!node.contains(s.focusNode)){select(undefined);return}
     const from=s.getRangeAt(0).startContainer;
     const start=(from.nodeType===1?from as Element:from.parentElement)?.closest('[data-testid^="folio-block-"]');
     const index=Number(start?.getAttribute("data-testid")?.slice("folio-block-".length));
     const text=s.toString().trim().slice(0,4000);
     select(text&&blocks[index]?{text,index}:undefined);
   }
   node.addEventListener("mouseup",capture);node.addEventListener("keyup",capture);
   node.addEventListener("touchend",capture);
   return ()=>{node.removeEventListener("mouseup",capture);node.removeEventListener("keyup",capture);node.removeEventListener("touchend",capture)};
 },[blocks,versions]);
 function ask(newChat:boolean){
   if(!quote||!w?.directory||w.hostId!==host.id)return;
   const {index,text}=quote,block=blocks[index];
   const locationLabel=tr("第 "+block.line+" 行","Line "+block.line);
   try{
     if(newChat){
       const key=attachmentKey(draftId(host.id,workspaceId),w.directory);
       if(!addQuote(key,{path,location:locationLabel,excerpt:text})){
         say(tr("请先移除一个附件。","Remove an attachment first."));return;
       }
       openScreen({screenId:"home",params:{folder:workspaceId,section:"new",focusId:String(Date.now())}});
     }else{
       const target=chatTabs(layout.get(),true).find(t=>t.tabId===chat?.tabId&&t.id===agentId);
       if(!target||!agentId||agent?.workspaceId!==workspaceId||agent.hostId!==host.id||composers.length!==1)throw Error();
       const id=crypto.randomUUID(),base=excerpt(text,id,location.origin+location.pathname,english());
       if(!base)return;
       const label=tr("摘录 · ","Excerpt · ")+file.name+" · "+locationLabel+" · "+id.slice(0,8);
       composers[0].addAttachment({sourceId,item:{...base,identifier:label,text:path+" · "+locationLabel+"\n"+base.text}});
       rememberPassage(JSON.stringify([host.id,workspaceId,agentId]),{path,label,index,paragraph:block.text},base.title);
       layout.focus(target.tabId);
       void composers[0].focus().catch(()=>say(tr("引用已加入对话","Quote added to chat")));
     }
     select(undefined);pick("");choose(false);
   }catch{say(tr("未能切换到对话，请检查工作区。","Could not open chat. Check your workspace."))}
 }
 function action(title:string,onPress:()=>void,primary=false){
   return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
    style={{minHeight:38,justifyContent:"center",paddingHorizontal:12,borderRadius:8,backgroundColor:primary?c.foreground:c.surface1}}>
    <Text style={{color:primary?c.surface0:c.foreground,fontSize:(theme.fontSize?.sm??12)}}>{title}</Text></Pressable>
 }
 if(versions)return <Backups {...props} close={()=>show(false)}/>;
 const ready=!!agentId&&composers.length===1&&agent?.workspaceId===workspaceId&&agent.hostId===host.id;
 return <View style={{flex:1,backgroundColor:c.surface0}}>
   <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",padding:10,gap:8,borderBottomWidth:1,borderColor:c.border}}>
     <Icon name="FileText" size={16} color={c.foregroundMuted}/>
     <Text numberOfLines={1} style={{flex:1,minWidth:90,fontSize:(theme.fontSize?.base??14),color:c.foreground}}>{file.name}</Text>
     {previous&&chats.length>1&&action(tr("返回对话","Back to chat"),()=>layout.focus(previous.tabId))}
     {!!chats.length&&action(chats.length===1?tr("返回对话","Back to chat"):tr("切换对话","Switch chat"),()=>chats.length===1?layout.focus(chats[0].tabId):choose(!choosing))}
     {quote&&action(tr("引用追问","Ask about selection"),()=>chats.length&&!ready?choose(true):ask(!chats.length),true)}
     {action(tr("版本","Versions"),()=>show(true))}
     {action(tr("打开原件","Open original"),()=>layout.open({panelId:"paseo/file",params:{path}},{placement:{type:"focused"}}))}
   </View>
   {choosing&&<ScrollView style={{maxHeight:180,flexGrow:0,backgroundColor:c.surface1}} contentContainerStyle={{gap:5,padding:10}}>
    <Text style={{fontSize:theme.fontSize?.base??14,color:c.foreground}}>{quote?tr("选择引用目标","Choose where to quote"):tr("返回对话","Back to chat")}</Text>
    {chats.map(t=><Pressable key={t.tabId} accessibilityRole="button" onPress={()=>{choose(false);if(quote)pick(t.tabId);else layout.focus(t.tabId)}} style={{padding:10,minHeight:44}}>
      <Text style={{fontSize:theme.fontSize?.base??14,color:c.foreground}}>{t.title||tr("未命名对话","Untitled chat")}</Text>
    </Pressable>)}
    {quote&&action(tr("引用到新对话","Quote in new chat"),()=>{choose(false);ask(true)})}
    {action(tr("取消","Cancel"),()=>choose(false))}
   </ScrollView>}
   <Text accessibilityLiveRegion="polite" style={{color:c.foregroundMuted,fontSize:(theme.fontSize?.sm??12),padding:10}}>{notice||(error?tr("无法读取，请打开原件。","Unable to read. Open the original."):quote?ready?tr("引用到 · ","Quote in · ")+chat?.title:chats.length?tr("请选择对话","Choose a chat"):tr("引用到新对话草稿","Quote in new chat draft"):tr("选中文字即可引用追问","Select text to ask about it"))}</Text>
   <ScrollView style={{flex:1}}>
    <View ref={root} style={{width:"100%",maxWidth:780,alignSelf:"center",paddingHorizontal:24,paddingBottom:80,gap:12}}>
     {blocks.map((b,i)=><View key={i} testID={"folio-block-"+i} style={{backgroundColor:mark===i?c.surface2:"transparent",padding:4,borderRadius:5}}>
       {file.extension==="md"?<Markdown>{b.text}</Markdown>:<Text selectable style={{color:c.foreground,fontSize:(theme.fontSize?.content??15),lineHeight:Math.round((theme.fontSize?.content??15)*1.6)}}>{b.text}</Text>}
     </View>)}
    </View>
   </ScrollView>
 </View>
}
