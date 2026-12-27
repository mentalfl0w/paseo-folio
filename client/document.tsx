import {forget} from "./browse-state";
import {wordAnchor,type WordAnchor} from "../shared/word-review";
import {NativeReview} from "./native-review";
import {addQuote,attachmentKey,draftId} from "./drafts";
import {palette} from "./visual";
import {english,tr} from "./lang";
import {useCatalog} from "./use-catalog";
import {documentTarget} from "./reader-target";
import {chatTabs,listen,rememberPassage,passageBridge,splitShare,type Passage} from "./passage";
import {excerpt,sourceId} from "../shared/excerpt";
import {useComposers,useAgent} from "@getpaseo/plugin/client";
import {uiSize,leading} from "./visual";
import {Desk} from "./desk";
import {Backups} from "./protection-panel";
import {useReading} from "./reading";
import {SourceStrip} from "./source-strip";
import {citations} from "../shared/citations";
import {parseSource} from "./provenance";
import {useInlineReview} from "./inline-review";
import {DocumentVersions} from "./version-panel";
import {type Switch} from "./editor-modes";
import {WordEditor} from "./word-editor";
import { documentPath } from "./reply-files";
import { usePendingReview, setPendingReview } from "./pending-review";
import { useWorkspace } from "@getpaseo/plugin/client";
import { Revision } from "./revision";
import { stage } from "./tasks";
import { Segments } from "./segments";
import type { HtmlFrameHandle } from "@getpaseo/plugin/client/ui";
import { useWorkspaceLayout } from "@getpaseo/plugin/client";
import React, { useMemo, useState } from "react";
import { TextInput, Text, View, Pressable, ScrollView } from "react-native";
import {
  useFileBytes,
  type PluginFilePanelProps,
} from "@getpaseo/plugin/client";
import { HtmlFrame, Icon } from "@getpaseo/plugin/client/ui";
import { renderer } from "./renderer";
function encode(bytes: Uint8Array) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(raw);
}
const max = 5 * 1024 * 1024;
export function DocumentPanel(props: PluginFilePanelProps & {initialReview?:boolean;originTab?:string;snapshot?:boolean}) {
  const [rev, refresh] = useState(0);
  const [protect,show]=useState(false);
  const [result, report] = useState("");
  if(protect)return <Backups {...props} close={()=>show(false)}/>;
  return props.file.size > max ? (
    <Text style={{ color: props.theme.colors.foreground }}>
      {tr("仅支持 5 MB 以内的 DOCX 预览","DOCX preview supports files up to 5 MB.")}</Text>
  ) : (
    <Reader
      key={JSON.stringify([props.file.path, rev])}
      backup={()=>show(true)}
      result={result}
      report={report}
      refresh={() => refresh((v) => v + 1)}
      {...props}
    />
  );
}
function Reader({
  initialReview,originTab,snapshot,backup,
  result,
  report,
  refresh,
  file,
  theme,
  workspaceId,
  host,
  tab,
  navigation,
  openScreen,
  layout,
}: PluginFilePanelProps & {
  initialReview?:boolean;originTab?:string;snapshot?:boolean;backup:()=>void;
  result: string;
  report: (msg: string) => void;
  refresh: () => void;
}) {
  const api = useWorkspaceLayout(workspaceId);
  const directory = useWorkspace(workspaceId, (w) =>
    w.hostId === host.id ? w.directory : null,
  );
  const root = directory?.replaceAll("\\", "/").replace(/\/$/, "") + "/";
  const absolute = file.path.replaceAll("\\", "/");
  const relative =
    directory && absolute.startsWith(root) ? absolute.slice(root.length) : null;
  const workspace=useWorkspace(workspaceId);
  const {data:catalog}=useCatalog(workspaceId,directory);
  const sources=Object.entries(workspace?.metadata??{}).flatMap(([key,value])=>{
    const record=value as {path?:string;source?:unknown;at:number};
    if(!relative||!key.startsWith("folio.result.")||record?.path!==relative)return [];
    const parsed=parseSource(record.source,relative);
    return parsed?[{inputs:parsed.inputs,at:record.at}]:[];
  }).sort((a,b)=>b.at-a.at)[0]?.inputs??[];
  const sourceList=encodeURIComponent(JSON.stringify(sources));
  const [source,selectSource]=useState<ReturnType<typeof citations>[number]>();
  const pendingKey = JSON.stringify([host.id, workspaceId, tab.id]);
  const pending = usePendingReview(pendingKey);
  const proposal =
    layout.platform === "web" && pending && pending.every(p=>p.path === relative)
      ? pending
      : null;

  const panes = useWorkspaceLayout(workspaceId, (s) => s.panes);
  const tabs=useWorkspaceLayout(workspaceId,s=>s.tabs);
  const chats=useMemo(()=>chatTabs(api.get(),true),[api,tabs,panes]);
  const [target,to]=useState("");
  const [origin,back]=useState(originTab??"");
  const previous=chats.find(t=>t.tabId===origin);
  const [switching,switchChat]=useState(false);
  const [choosing,pickChat]=useState(false);
  const visible=chats.filter(t=>t.visible);
  const destination=chats.length===1?chats[0]:chats.find(t=>t.id===target)??previous??(visible.length===1?visible[0]:undefined);
  const agentId=destination?.id;
  function returnToChat(){
    reading.restoreChat();
    if(destination)api.focus(destination.tabId);
  }
  const agent=useAgent(agentId??"");
  const composers=useComposers(agentId?{agentId}:{focused:true});
  const [width,measure]=useState(800);
  const hideZoom=width<=Math.max(810,60*(theme.fontSize?.base??14));
  const tight=width<Math.max(620,540*(theme.fontSize?.base??14)/14);
  const [extra,options]=useState(false);
  const main = panes.filter((p) => p.kind === "main");
  const pane = main.find((p) => p.tabIds.includes(tab.id));
  const other = pane && main.length === 2 && main.find((p) => p !== pane);
  const split = pane && main.length === 1 && pane.tabIds.length > 1;
  const [error, fail] = useState(false);
  function move() {
    if (!pane) return;
    setMenu(false);
    try {
      if (split)
        api.move(tab.id, {
          type: "split",
          paneId: pane.id,
          side: "right",
          size: splitShare(width,theme.fontSize?.base),
        });
      else if (other) api.move(tab.id, { type: "pane", paneId: other.id });
    } catch {
      fail(true);
    }
  }
  const state = useFileBytes(file);
  const [fluid, set] = useState(true);
  const bytes = state.status === "ready" ? state.bytes : null;
  const data = useMemo(
    () => (bytes && bytes.length <= max ? encode(bytes) : null),
    [bytes],
  );
  const c = theme.colors,skin=palette(c);
  const reading=useReading({host,workspaceId,tab,file,theme});
  const frame=reading.frame;
  const [findTitle,filterTitle]=useState("");
  const [outline, list] = useState<string[]>([]);
  const [count, total] = useState(0);
  const [expanded, expand] = useState(false);
  const [revision,prepare]=useState<{text:string;anchor?:WordAnchor;pending:boolean}>();
  const [quote, choose] = useState("");
  const [notice, tell] = useState("");
  const [mark,markSelection]=useState<{index:number;paragraph:string;text:string}>();
  const changed=React.useRef(false);
  const [ready,setReady]=useState(false);
  React.useEffect(()=>{
    if(!ready||!data)return;
    return listen(pendingKey,p=>{
      if(p.path!==relative)return;
      back(p.originTab??"");to("");switchChat(false);
      choose("");expand(false);setMenu(false);report("");
      changed.current=!!p.stamp&&p.stamp!==String(file.modifiedAt);
      frame.current?.postMessage({kind:"folio-reveal",index:p.index,paragraph:p.paragraph,signature:p.signature});
    });
  },[ready,data,pendingKey,relative]);
  function ask(){
    if(!agentId||!agent||agent.hostId!==host.id||agent.workspaceId!==workspaceId||composers.length!==1){
      tell(tr("请先选择本文件夹中的一个对话。","Choose a chat in this folder first."));return;
    }
    if(!mark||mark.text!==quote||!relative||documentPath(relative)!==relative){
      tell(tr("请重新选中正文中的文字。","Select text in the document again."));return;
    }
    const label=tr("摘录 · ","Excerpt · ")+file.name.replace(/\.docx$/i,"")+tr(" · 第"," · Paragraph ")+(mark.index+1)+tr("段 · "," · ")+crypto.randomUUID().slice(0,8);
    const base=excerpt(revision?.text||quote,crypto.randomUUID(),location.origin+location.pathname,english());
    if(!base)return;
    const item={...base,identifier:label,text:tr("来源：《","Source: “")+file.name+tr("》第","”, paragraph")+(mark.index+1)+tr("段起\n","onward\n")+base.text};
    const composer=composers[0];
    try{
      if(!composer.attachments.some(a=>a.item.identifier?.startsWith(label.slice(0,-8))&&a.item.text===item.text))
        composer.addAttachment({sourceId,item});
      else {choose("");returnToChat();return}
      rememberPassage(JSON.stringify([host.id,workspaceId,agentId]),{...mark,fileId:catalog?.ids[relative],stamp:String(file.modifiedAt),path:relative,label},item.title);
      choose("");returnToChat();
      void composer.focus().catch(()=>report(tr("已加入引用，请打开原对话继续。","Quote added. Continue in the original chat.")));
    }catch{tell(tr("无法加入引用，请尝试复制摘录。","Cannot add quote. Try copying the excerpt."))}
  }
  const [menu, setMenu] = useState(false);
  React.useEffect(() => {
    markSelection(undefined);
    selectSource(undefined);
    choose("");
    tell("");
    list([]);
    total(0);
    expand(false);
  }, [data, fluid]);
  function receive(m: unknown) {
    reading.receive(m);
    if (!m || typeof m !== "object" || !("kind" in m)) return;
    if(m.kind==="folio-selection"&&"index" in m&&typeof m.index==="number"&&Number.isInteger(m.index)&&m.index>=0&&"paragraph" in m&&typeof m.paragraph==="string"&&m.paragraph.length<=50000&&"text" in m&&typeof m.text==="string"){
      markSelection({index:m.index,paragraph:m.paragraph,text:m.text});options(false);pickChat(false);
    }
    if(m.kind==="folio-revealed"&&"found" in m)report(m.found?(changed.current?tr("文件已变更，请复核所定位的原文。","The file changed. Verify the highlighted passage."):""):tr("原文已变化或有多处相同段落，无法准确定位。","The source changed or the paragraph is ambiguous."));
    if(m.kind==="source"&&"label" in m&&typeof m.label==="string"&&m.label.length<650){
      const ref=citations(m.label,sources).find(r=>r.label===m.label);
      if(ref)selectSource(ref);
    }
    if (
      m.kind === "outline" &&
      "titles" in m &&
      Array.isArray(m.titles) &&
      m.titles.every((t) => typeof t === "string")
    ) {
      setReady(true);list(m.titles.slice(0, 200));
      if ("count" in m && typeof m.count === "number") total(m.count);
    }
    if (m.kind === "quote" && "text" in m && typeof m.text === "string") {
      const r=("revision" in m?m.revision:null) as {text?:unknown;anchor?:unknown;pending?:unknown}|null;
      const parsed=wordAnchor.safeParse(r?.anchor);
      prepare(parsed.success&&typeof r?.text==="string"?{text:r.text,anchor:parsed.data,pending:r.pending===true}:undefined);
      options(false);switchChat(false);setMenu(false);pickChat(false);
      choose(m.text.slice(0, 4000));
      tell("long" in m && m.long ? tr("仅保留前 4000 字","First 4,000 characters only") : "");
    }
  }
  async function copy() {
    try {
      const env = globalThis as unknown as {
        navigator: { clipboard: { writeText: (s: string) => Promise<void> } };
      };
      await env.navigator.clipboard.writeText(
        "《" + file.name + "》\n" + quote,
      );
      tell(tr("已复制，可粘贴到对话","Copied. Paste in chat."));
    } catch {
      tell(tr("请选中上方文字手动复制","Select the text above to copy manually."));
    }
  }
  const html = useMemo(
    () =>
      data
        ? `<style>
 body{margin:0;background:${skin.canvas};padding:clamp(4px,1.6vw,16px);overflow-wrap:anywhere}
 aside{font:14px sans-serif;color:${c.foregroundMuted}}
 main{margin:auto;width:fit-content}
 section.docx{background:white!important;margin:0 auto 12px;box-shadow:0 1px 5px #0001;color:#25342F}
 section.docx p{line-height:1.8}
 ${fluid ? "main{width:100%;max-width:760px}section.docx article p{line-height:1.85!important;scroll-margin-top:18px}section.docx article p.docx_title,section.docx article p.docx_title span{font:600 clamp(21px,5vw,27px)/1.5 sans-serif!important;color:#1c3831!important;border-color:#90b7a9!important}section.docx article p[class*=docx_heading],section.docx article p[class*=docx_heading] span{color:#216951!important;font:600 18px/1.55 sans-serif!important}@media(max-width:440px){section.docx .docx_title,section.docx .docx_title span{font-size:clamp(22px,7vw,28px)!important;line-height:1.45!important}}section.docx{width:100%!important;min-width:0!important;padding:clamp(18px,5vw,42px)!important}section.docx article{column-count:1!important}section.docx p{font-size:16px!important}section.docx article p:not([class*=heading]):not(.docx_title) span{line-height:1.9!important}img,table{max-width:100%!important}" : ""}
 .folio-source{cursor:pointer;border:0;font:500 14px/1.75 system-ui;color:#216951;background:#eaf4ef;border-radius:5px;padding:1px 6px;margin:2px 0}
 .folio-source:hover,.folio-source.selected{background:#216951;color:white}
 main[data-mode=read] section.docx{border-radius:10px;box-shadow:0 1px 4px #18233912;min-height:calc(100vh - 28px)}
 main[data-mode=read] section.docx article p{margin-bottom:16px!important}
 main[data-mode=read] section.docx article p.docx_title{padding-bottom:18px!important;margin-bottom:22px!important;border-bottom:1px solid #dfe6e2!important}
 main[data-mode=read] section.docx article p[class*=docx_heading]{margin-top:32px!important}
 main[data-mode=read] section.docx{padding:clamp(24px,6.5vw,58px)!important;border:1px solid #e3e7e3;box-shadow:0 4px 16px #143c3009}
 main[data-mode=read] section.docx article p.docx_title:before{content:"";display:block;width:30px;height:4px;background:#298165;border-radius:3px;margin-bottom:20px}
 main[data-mode=read] section.docx article p.docx_title{border:0!important;padding-bottom:4px!important}
 main[data-mode=read] section.docx article p[class*=docx_heading]{border-top:1px solid #e6ebe8;padding-top:22px!important}
 main[data-mode=read] .folio-source{padding:3px 8px;border-radius:7px}
 main[data-mode=read] section.docx{background:${c.surface0}!important;border-radius:16px;border-color:${skin.line}}
 main[data-mode=read] section.docx article :is(p,span,li,h1,h2,h3){color:${skin.ink}!important;background-color:transparent!important}
 main[data-mode=read] section.docx article p[class*=heading]{color:${skin.emphasis}!important;border-color:${skin.line}}
 main[data-mode=read] a{color:${skin.emphasis}!important;text-decoration:underline}
 @media(max-width:480px){main[data-mode=read] section.docx{padding:18px!important}main[data-mode=read] table{display:block;overflow:auto}}
 </style><aside>${tr("正在排版…","Preparing pages…")}</aside><main data-sources="${sourceList}" data-mode="${fluid ? "read" : "page"}"></main><script id="data" type="application/octet-stream">${data}</script><script>${renderer}</script>`
        : "",
    [data, sourceList, c.surface0,skin.ink,skin.line,skin.canvas,skin.emphasis,c.surface2, c.foregroundMuted, fluid],
  );
  const [edit, openEdit] = useState(false);
  const [free, openFree] = useState(false);
  const [history,openHistory]=useState(false);
  const switchMode:NonNullable<Switch["switchMode"]>=mode=>{
    openEdit(mode==="review");openFree(mode==="free");choose("");setMenu(false);expand(false);
  };
  const review=useInlineReview({workspaceId,theme,file,host},html,bytes);
  const [native,track]=useState<string|null>(initialReview?"":null);
  const selected=revision?.text??quote;
  const canTrack=layout.platform==="web"&&relative&&/\.docx$/.test(relative)&&!!html;
  if(native!==null&&bytes&&relative&&canTrack)return <NativeReview key={relative} {...{theme,host,workspaceId,tab,bytes,html}} source={relative} selection={native} anchor={revision?.anchor} pending={revision?.pending} exit={()=>track(null)}
    outputs={()=>{forget(host.id);openScreen({screenId:"home",params:{folder:workspaceId,section:"outputs",focusId:String(Date.now())}})}}
    open={(path,review)=>{api.open({...documentTarget(path),params:{path,...review?{review:"word"}:{},...destination?{chat:destination.tabId}:{}}},{placement:{type:"focused"}});track(null);choose("")}}/>;
  if(review.panel)return review.panel;
  if ((edit || free || proposal) && bytes)
    return <WordEditor switchMode={proposal?undefined:switchMode} {...{file,theme,workspaceId,host,tab,navigation}} bytes={bytes} proposals={proposal||[]} free={free&&!proposal} key={proposal?JSON.stringify(proposal):free?"free":"manual"} exit={()=>{
      if(proposal)setPendingReview(pendingKey);openEdit(false);openFree(false);choose("");
    }}/>;
  if(history&&bytes)
    return <Revision host={host.id} keyId={workspaceId} theme={theme} file={file} bytes={bytes} quote="" exit={()=>openHistory(false)} finish={msg=>{report(msg);refresh();openHistory(false)}}/>;
  function action(label: string, run: () => void, selected = false) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={run}
        style={{
          paddingHorizontal: 8,
          paddingVertical: 9,
          minHeight:44,justifyContent:"center",
          borderRadius: 7,
          backgroundColor: label===tr("引用追问","Ask about selection")?skin.accent:selected ? skin.soft : "transparent",
        }}
      >
        <Text style={{ fontSize:uiSize(theme,13), color: label===tr("引用追问","Ask about selection")?skin.onAccent:skin.ink }}>{label}</Text>
      </Pressable>
    );
  }
  const tools=<> 
        {action(fluid?tr("版式","Page layout"):tr("流式阅读","Reading view"),()=>set(!fluid),!fluid)}
        {!!outline.length &&
          action(
            tr("目录","Outline"),
            () => {
              setMenu(false);
              expand(!expanded);
            },
            expanded,
          )}
        {layout.platform==="web"&&bytes&&<>
          {action(tr("编辑文档","Edit document"),()=>switchMode("free"))}
          {action(tr("分段编辑","Edit paragraphs"),()=>switchMode("review"))}
          {hideZoom&&<>
          {action(tr("缩小","Zoom out"),()=>reading.zoomBy(-10))}
          {action(tr("重置缩放","Reset zoom")+" · "+reading.scale+"%",()=>reading.zoomBy(0))}
          {action(tr("放大","Zoom in"),()=>reading.zoomBy(10))}</>}
        </>}
        {layout.compact
          ? action(tr("关闭预览","Close preview"), () => api.close(tab.id))
          : pane && (split || other)
            ? action(error ? tr("重试","Retry") : split ? tr("并排查看","Split view") : tr("合回同栏","Merge panes"), move)
            : null}
  </>;
  const toolbar=<View style={{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:4}}>
        {!!chats.length&&action(destination?tr("返回对话","Back to chat"):tr("切换对话","Switch chat"),()=>{
          if(destination)returnToChat();
          else{setMenu(true);switchChat(true)}
        })}
        {canTrack&&action(tr("Word 修订","Word revisions"),()=>{track("");setMenu(false)},true)}
        {layout.platform==="web"&&review.trigger}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("文档操作","Document actions")}
          accessibilityState={{ expanded: menu }}
          onPress={() => {
            expand(false);
            setMenu(!menu);
          }}
          style={{
            padding: 8,minHeight:44,flexDirection:"row",alignItems:"center",gap:5,
            borderRadius: 7,
            backgroundColor: menu ? c.surface2 : "transparent",
          }}
        >
          <Icon name="Ellipsis" size={19} color={c.foreground} />{tight&&<Text style={{color:c.foreground,fontSize:uiSize(theme,13)}}>{tr("工具","Tools")}</Text>}
        </Pressable>
  </View>;
  return (
    <Desk {...{file,host,workspaceId,tab,layout,theme,reading,toolbar}}><View onLayout={e=>measure(e.nativeEvent.layout.width)} style={{ flex: 1, backgroundColor: c.surface0 }}>
      {relative&&layout.platform==="web"&&<ScrollView style={{maxHeight:320,flexGrow:0}}>
        <DocumentVersions inline={review.open} workspace={workspaceId} path={relative} {...{theme,host,navigation}} open={path=>{
         try{api.open(documentTarget(path),{placement:{type:"focused"}})}catch{report(tr("文件无法打开，请检查所在位置。","Check the file location."))}
        }}/>
      </ScrollView>}
      {menu && (
        <View
          style={{
            backgroundColor: c.surface1,
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderBottomWidth: 1,
            borderColor: c.border,
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          {tools}
          {destination&&chats.length>1&&action(tr("切换对话","Switch chat"),()=>switchChat(!switching))}
          {switching&&<ScrollView style={{width:"100%",maxHeight:150}}>{chats.map(t=><Pressable key={t.tabId} accessibilityRole="button" onPress={()=>{to(t.id);switchChat(false);setMenu(false);reading.restoreChat();api.focus(t.tabId)}} style={{padding:10,minHeight:44}}>
            <Text style={{fontSize:uiSize(theme,14),color:c.foreground}}>{t.title}</Text>
          </Pressable>)}</ScrollView>}
          {snapshot?action(tr("打开原件","Open original"),()=>api.open({panelId:"paseo/file",params:{path:relative??absolute}},{placement:{type:"focused"}})):layout.platform==="web"&&action(tr("文件保护","File history"),backup)}
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              minWidth: 100,
              color: c.foregroundMuted,
              fontSize:uiSize(theme,13),
            }}
          >
            {file.name}
            {count > 0 ? " · " + count + tr(" 字符"," characters") : ""}
          </Text>
          {layout.platform === "web" &&
            bytes && !snapshot &&
            action(tr("版本记录","Versions"), () => {
              setMenu(false);
              report("");
              openHistory(true);
            })}
        </View>
      )}
      {expanded&&outline.length>8&&<TextInput accessibilityLabel={tr("搜索目录","Search outline")} placeholder={tr("搜索目录","Search outline")} placeholderTextColor={c.foregroundMuted} value={findTitle} onChangeText={filterTitle} style={{padding:10,minHeight:44,fontSize:uiSize(theme,15),color:c.foreground,backgroundColor:c.surface1}}/>}
      {expanded && (
        <ScrollView
          style={{ maxHeight: 170, flexGrow: 0, backgroundColor: c.surface1 }}
          contentContainerStyle={{ padding: 8 }}
        >
          {outline.map((title, i) => !title.toLowerCase().includes(findTitle.trim().toLowerCase())?null:(
            <Pressable
              key={i}
              accessibilityRole="button"
              onPress={() => {
                expand(false);filterTitle("");
                frame.current?.postMessage({ kind: "jump", index: i });
              }}
              style={{ padding: 9 }}
            >
              <Text
                numberOfLines={1}
                style={{ color: c.foreground, fontSize:uiSize(theme,14) }}
              >
                {i + 1}　{title}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {!!result && action(result + "　×", () => report(""))}
      {quote !== "" && (
        <View style={{ backgroundColor: c.surface0, borderBottomWidth:1,borderColor:skin.line,paddingHorizontal:10,paddingVertical:5,gap:3 }}>
          {notice.startsWith(tr("请选中","Select")) ? (
            <TextInput
              accessibilityLabel={tr("摘录全文","Full excerpt")}
              multiline
              readOnly
              selectTextOnFocus
              value={"《" + file.name + "》\n" + quote}
              style={{
                color: c.foreground,
                backgroundColor: c.surface0,
                padding: 8,
                height: 86,
                fontSize:uiSize(theme,14),
              }}
            />
          ) : extra&&<Text selectable numberOfLines={3} style={{color:c.foreground,fontSize:uiSize(theme,14),lineHeight:leading(theme,21)}}>{revision?.text||quote}</Text>}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            {(extra||!!notice)&&<Text style={{flexGrow:1,flexShrink:1,minWidth:90,color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>
              {notice || (revision?.text||quote).length + tr(" 字符"," characters")}
            </Text>}
            {!notice&&!extra&&<View style={{flexGrow:1}}/>}
            {canTrack&&!!selected&&selected.length<=1500&&!/[\r\n]/.test(selected)&&action(tr("修订选文","Revise selection"),()=>track(selected))}
            {chats.length>1&&destination&&<Pressable accessibilityRole="button" accessibilityLabel={tr("更换引用对话","Change target chat")} onPress={()=>pickChat(!choosing)} style={{maxWidth:210,minHeight:44,flexDirection:"row",alignItems:"center",gap:5,paddingHorizontal:8}}>
              <Text numberOfLines={1} style={{flexShrink:1,color:c.foregroundMuted,fontSize:uiSize(theme,13)}}>{destination.title}</Text><Icon name="ChevronDown" size={14} color={c.foregroundMuted}/>
            </Pressable>}
            {chats.length>1&&choosing&&<View style={{width:"100%",gap:4}}>
              <Text style={{color:c.foreground,fontSize:uiSize(theme,14)}}>{tr("选择对话","Choose chat")}</Text>
              <ScrollView style={{maxHeight:120}}>{chats.map(t=><Pressable accessibilityRole="button" key={t.tabId} accessibilityState={{selected:t.id===agentId}} onPress={()=>{to(t.id);pickChat(false)}} style={{minHeight:44,justifyContent:"center"}}>
                <Text numberOfLines={2} style={{fontSize:uiSize(theme,14),color:c.foreground}}>{t.id===agentId?"✓ ":""}{t.title}</Text>
              </Pressable>)}</ScrollView>
            </View>}
            {layout.platform==="web"&&relative&&documentPath(relative)===relative&&chats.length
              ?action(tr("引用追问","Ask about selection"),agentId?ask:()=>pickChat(!choosing),true)
              :layout.platform==="web"&&relative&&directory&&mark&&mark.text===quote
              ?action(tr("引用追问","Ask about selection"),()=>{
                if(!addQuote(attachmentKey(draftId(host.id,workspaceId),directory),{path:relative,location:"正文 "+(mark.index+1),excerpt:quote})){
                  tell(tr("请先移除一个附件。","Remove an attachment first."));return;
                }
                openScreen({screenId:"home",params:{folder:workspaceId,section:"new",focusId:String(Date.now())}});
                choose("");
              },true)
              :action(
              tr("引用","Quote"),
              () => {
                stage(host.id, workspaceId, {
                  name: tr("文档引用","Document quote"),
                  text: "《" + file.name + "》\n" + quote,
                });
                tell(tr("请在本工作区已有对话中点「插入引用」","Click Insert quote in an existing workspace chat."));
              },
              true,
            )}
            {action(extra?tr("收起","Collapse"):tr("更多操作","More actions"),()=>options(!extra))}
            {extra&&<>
            {layout.platform === "web" &&
              relative &&
              documentPath(relative) === relative &&
              quote.length < 4000 &&
              action(tr("请求修改","Request changes"), () => {
                stage(host.id, workspaceId, {
                  name: tr("Word 修改建议","Word suggestions"),
                  text:
                    tr("请根据我在草稿里的要求改写下面的原文，不直接修改任何文件。保留原文的完整单段内容作为 before，将替换文本填入 after。请输出一个语言标记为 folio-edit 的 Markdown 代码块，包含以下结构的 JSON：\n","Revise the passage using my instructions. Do not edit files. Return a folio-edit Markdown block with the complete original paragraph in before and the replacement in after.\n") +
                    JSON.stringify({
                      path: relative,
                      before: quote,
                      after: tr("在此填入替换文字","Enter replacement text here"),
                    }),
                });
                tell(tr("在本工作区已有对话中插入引用并发送，可保留或追加具体要求。","Insert the quote into a workspace chat and add instructions before sending."));
              })}
            {layout.platform === "web" &&
              quote.length < 4000 &&
              action(tr("进入编辑","Edit document"), () => openEdit(true))}
            {action(tr("复制摘录","Copy excerpt"), copy)}</>}
            {action(tr("取消","Cancel"), () => choose(""))}
          </View>
        </View>
      )}
      {html ? (
        <HtmlFrame
          ref={frame}
          onMessage={receive}
          html={html+reading.script+passageBridge}
          fill
          scrollEnabled
        />
      ) : (
        <Text style={{ color: c.foreground }}>
          {state.status === "loading"
            ? tr("正在读取文档…","Loading document…")
            : tr("无法读取文档，请检查文件及大小。","Check the file and its size.")}
        </Text>
      )}
      {source&&<SourceStrip key={source.label} refData={source} workspaceId={workspaceId} theme={theme} close={()=>{selectSource(undefined);frame.current?.postMessage({kind:"clear-source"})}}/>}
    </View></Desk>
  );
}
