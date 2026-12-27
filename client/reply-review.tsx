import {english,tr} from "./lang";
import {documentTarget,isDocumentPanel} from "./reader-target";
import {splitShare} from "./passage";
import {uiSize,leading} from "./visual";
import {useCatalog} from "./use-catalog";
import {catalogRpc} from "../shared/catalog";
import {locate} from "./locations";
import {continuePrompt,previous,missingFormats,type Saved} from "../shared/continuation";
import {taskMessage} from "./task-message";
import {useRpc} from "@getpaseo/plugin/client";
import {currentRpc} from "../shared/archive";
import {resumeTask} from "./resume";
import {parseRun,runKey} from "../shared/work-run";
import { palette } from "./visual";
import { Icon } from "@getpaseo/plugin/client/ui";
import { WorkRunCard } from "./work-run";
import { OfficeProposal } from "./office-proposal";
import { officeProposals, type OfficeSpec } from "../shared/office-task";
import { Delivery } from "./delivery";
import { turns, resultKey } from "./turns";
import { officePath } from "./reply-files";
import React, { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  useAgent,useComposers,
  useWorkspace,
  usePaseo,
  useWorkspaceLayout,
  type PluginChatFooterItemProps,
} from "@getpaseo/plugin/client";
import { setPendingReview } from "./pending-review";
import { replyEditProposals, type EditProposal } from "./reply-files";

export function ReplyReview(props: PluginChatFooterItemProps) {
  const agent = useAgent(props.agentId);
  if (!agent || agent.hostId !== props.host.id) return null;
  return <>
    <WorkRunCard key={agent.id} {...props} workspaceId={agent.workspaceId} />
    {agent.status==="error"&&<Text style={{color:props.theme.colors.foregroundMuted,fontSize:uiSize(props.theme,12)}}>{tr("任务失败，请查看对话中的错误详情。未自动重发。","Task failed. Check chat for details. Nothing resent.")}</Text>}
    {(agent.status==="idle"||agent.status==="error")&&<ReviewLinks
      key={JSON.stringify([props.host.id,agent.id,agent.workspaceId,agent.lastActivityAt])}
      {...props} cwd={agent.cwd} workspaceId={agent.workspaceId}
    />}
  </>;
}

function ReviewLinks(props: PluginChatFooterItemProps & { workspaceId: string; cwd: string }) {
  const {
  agentId,
  cwd,
  workspaceId,
  theme,
  layout,
  host,
}=props;
  const api = usePaseo();
  const current=useRpc(currentRpc);
  const [composer]=useComposers({agentId});
  const footer=useRef<View>(null);
  const draft=useRef(composer);
  draft.current=composer;
  const panes = useWorkspaceLayout(workspaceId);
  const inFlight = useRef(false);
  const [loading, setLoading] = useState(false);
  const directory = useWorkspace(workspaceId, (w) =>
    w.hostId === host.id ? w.directory : null,
  );
  const {data:listing,reload}=useCatalog(workspaceId,directory===cwd?directory:null);
  const scan=useRpc(catalogRpc);
  const [tight,setTight]=useState(false);
  const [row, setRow] = useState<ReturnType<typeof turns>[number]>(),

    [collapsed, hide] = useState(false);
  const workspace=useWorkspace(workspaceId);
  const confirmed = row && workspace?.hostId===host.id ? Object.entries(workspace.metadata).flatMap(([k,v])=>{
    if(!v||typeof v!=="object")return [];
    const r=v as {agent?:string;path?:string;origin?:string};
    return r.agent===agentId && r.origin==="writes" && r.path && officePath(r.path)===r.path && k===resultKey(agentId,r.path,row.source.turn)?[r.path]:[];
  }):[];
  const task=row&&taskMessage(row.title);
  const receipt=(turn:number,path:string)=>{
    const record=workspace?.metadata[resultKey(agentId,path,turn)] as {agent:string;path:string;origin:string;receipt?:{sha256:string}}|undefined;
    return record?.agent===agentId&&record.path===path&&record.origin==="writes"?record.receipt?.sha256:undefined;
  };
  const prior=task&&row?previous(row.title)?.saved.filter(([t,p])=>t<row.source.turn&&receipt(t,p))??[]:[];
  const saved:Saved[]=[...prior,...confirmed.map((p):Saved=>[row!.source.turn,p])];
  const paths=row?[...new Set([...row.writes,...confirmed,...prior.map(([,p])=>p),...row.links])]:[];
  const missing=task&&saved.length?missingFormats(row!.title,paths.filter(p=>saved.some(([,file])=>p===file))):[];
  async function continueWork(){
    if(!row||!composer||loading)return;
    if(composer.prompt.trim()){setMessage(tr("输入框里已有内容，已为你保留。","Existing draft preserved."));return}
    setLoading(true);
    try{
      const fresh=await scan({workspace:workspaceId});
      const relocated:Saved[]=[];
      for(const [t,path] of saved){
        const resolved=locate(fresh,path);
        relocated.push([t,resolved]);
        const bytes=await current({workspace:workspaceId,path:resolved});
        const digest=await crypto.subtle.digest("SHA-256",new Uint8Array(bytes));
        if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")!==receipt(t,path))throw Error();
      }
      if(!draft.current||draft.current.prompt.trim()){setMessage(tr("已保留输入框里的内容。","Composer text preserved."));return}
      let title=row.title;
      for(const input of task?.paths??[]){
        const moved=locate(fresh,input);
        if(moved!==input)title=title.replaceAll(JSON.stringify(input),JSON.stringify(moved));
      }
      composer.setPrompt(continuePrompt(title,relocated,english()));void composer.focus();
      setMessage(tr("已核对文件，确认发送后继续。","Files verified. Confirm before sending."));
    }catch{setMessage(tr("文件已变化或无法核对，请先打开确认。","File changed or unverified. Open to check."))}
    finally{setLoading(false)}
  }
  React.useEffect(() => {
    if (directory === cwd) void findDocuments();
  }, [directory, cwd]);
  const [proposals, setProposals] = useState<EditProposal[]>([]);
  const [office, setOffice] = useState<OfficeSpec[]>([]);
  const [message, setMessage] = useState("");
  const c = theme.colors, v=palette(c);

  async function findDocuments() {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setRow(undefined);

    setProposals([]);
    setOffice([]);
    setMessage("");
    try {
      const page = await api.agents.ref(agentId).timeline.refetch({
        direction: "tail",
        limit: 1,
        wholeTurns: true,
        projection: "projected",
      });
      if (
        page.error ||
        page.agentId !== agentId ||
        page.gap ||
        page.staleCursor
      ) {
        setMessage(tr("暂无法读取当前回复，请重试。","Cannot read current reply. Retry."));
        return;
      }
      const entries = page.entries.filter(
        (entry: { seqStart: number; seqEnd: number }) =>
          entry.seqStart >= (page.activeSegmentStartSeq ?? 0) &&
          !page.retirements?.some(
            (r: { retireFromSeq: number; seq: number }) =>
              entry.seqEnd >= r.retireFromSeq && entry.seqStart < r.seq,
          ),
      );
      entries.sort((a, b) => b.seqStart - a.seqStart);
      const found = turns(entries, cwd, true)[0];
      if (!found) return;
      const edits =
        layout.platform === "web" ? replyEditProposals(entries) : [];
      setRow(found);
      setProposals(edits);
      setOffice(officeProposals(entries));
    } catch {
      setMessage(tr("暂无法读取当前回复，请重试。","Cannot read current reply. Retry."));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  function open(path: string, proposal?: EditProposal[]) {
    try {
      const state=panes.get();
      const mains=state.panes.filter(p=>p.kind==="main");
      const pane=mains[0];
      const width=(footer.current as unknown as HTMLElement)?.closest?.('[data-testid^="workspace-pane-"]')?.clientWidth??1100;
      const split=width>=920&&!layout.compact && mains.length===1 && pane && pane.id===state.focusedPaneId;
      // Reuse a document pane as another tab, leaving other plugins and drafts intact.
      const chat=state.tabs.find(t=>t.params.agentId===agentId)?.paneId;
      const documents=mains.find(p=>p.id!==chat&&state.tabs.some(t=>t.paneId===p.id&&isDocumentPanel(t.panelId)));
      const location = panes.open(
        documentTarget(path),
        { placement: !layout.compact&&documents?{type:"pane",paneId:documents.id}:split ? {type:"split",paneId:pane.id,side:"right",size:splitShare(width,theme.fontSize?.base)} : { type: layout.compact||width<920 ? "focused" : "beside" } },
      );
      if (proposal)
        setPendingReview(
          JSON.stringify([host.id, workspaceId, location.tabId]),
          proposal,
        );
      setMessage("");
    } catch {
      setMessage(tr("无法打开文档。请在工作区文件列表中确认该路径。","Check the document path in workspace files."));
    }
  }

  function button(title: string, onPress: () => void, disabled = false) {
    return (
      <Pressable
        key={title}
        accessibilityRole="button"
        onPress={onPress}
        disabled={disabled}
        style={{
          paddingHorizontal: 10,
          paddingVertical: 5,
          borderRadius: 7,
          backgroundColor:
            title === tr("刷新","Refresh") || title === tr("收起","Collapse") || title === tr("展开","Expand")
              ? "transparent"
              : c.surface2,
          maxWidth: "100%",
        }}
      >
        <Text style={{ color: c.foreground, fontSize:uiSize(theme,13) }}>{title}</Text>
      </Pressable>
    );
  }

  const run=parseRun(workspace?.metadata[runKey(agentId)]);
  const resume=row&&directory===cwd&&!paths.length&&!office.length&&!proposals.length&&resumeTask(row.title,row.source.turn,run);
  if(resume&&composer)return <View style={{backgroundColor:v.soft,borderRadius:12,padding:13,gap:7,marginVertical:8,maxWidth:650}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
      <Icon name="History" size={17} color={v.emphasis}/>
      <Text style={{fontSize:uiSize(theme,14),fontWeight:"600",color:v.ink,flex:1}}>{tr("本轮已读取","Read this turn")}{resume.read.length} {tr("份资料","files")}</Text>
      <Pressable accessibilityRole="button" onPress={()=>{
        if(composer.prompt.trim()&&composer.prompt!==resume.prompt){setMessage(tr("输入框里已有内容，已为你保留。","Existing draft preserved."));return}
        composer.setPrompt(resume.prompt);void composer.focus();setMessage(tr("已填入原要求和资料，请确认后发送。","Instructions and files restored. Review before sending."));
      }} style={{backgroundColor:v.accent,paddingVertical:8,paddingHorizontal:12,borderRadius:8}}>
       <Text style={{color:v.onAccent,fontSize:uiSize(theme,13),fontWeight:"600"}}>{tr("继续任务","Resume task")}</Text>
      </Pressable>
    </View>
    <Text style={{fontSize:uiSize(theme,13),color:v.ink}}>{resume.read.join("　·　")}</Text>
    <Text style={{fontSize:uiSize(theme,12),color:c.foregroundMuted}}>{message||tr("尚无文件交付。继续时会填入原要求和资料，由你确认发送。","No output yet. Review the restored request and files before sending.")}</Text>
  </View>;

  if (
    directory !== cwd ||
    (!paths.length && !proposals.length && !office.length && !message)
  )
    return null;
  const partial=!!missing.length&&row&&composer&&run?.turn===row.source.turn&&!run.steps.some(s=>s.state==="running")&&saved.length<=24;
  return (
    <View ref={footer} collapsable={false} onLayout={e=>setTight(e.nativeEvent.layout.width<520)} style={{paddingVertical:6,maxWidth:820,marginHorizontal:8,marginVertical:4,gap:8}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:9}}>
        <Icon name="Files" size={17} color={v.emphasis}/>
        <Text style={{fontSize:uiSize(theme,15),fontWeight:"600",color:v.ink,flex:1}}>{paths.length?tr("本次成果  ·  ","Outputs ·  ")+paths.length:office.length?tr("生成方案","Proposal"):tr("文档审阅","Document review")}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("刷新","Refresh")} onPress={()=>{reload();void findDocuments()}} style={{padding:6}}><Icon name="RefreshCw" size={15} color={c.foregroundMuted}/></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={collapsed?tr("展开","Expand"):tr("收起","Collapse")} onPress={()=>hide(!collapsed)} style={{padding:6}}><Icon name={collapsed?"ChevronDown":"ChevronUp"} size={16} color={c.foregroundMuted}/></Pressable>
      </View>
      {!collapsed && (
        <>
          {row&&paths.length>0&&<View style={{flexDirection:tight?"column":"row",flexWrap:"wrap",gap:9}}>
          {paths.map((path,i)=>{
            const carried=prior.find(([,p])=>p===path);
            return <View key={path} style={{backgroundColor:c.surface0,borderColor:v.line,borderWidth:1,borderRadius:v.radius,paddingHorizontal:12,paddingVertical:5,width:tight?"100%":undefined,flexBasis:tight?undefined:"47%",flexGrow:1,minWidth:0}}>
              <Delivery grouped refresh={findDocuments} details={<WorkRunCard {...props} mode="details" turn={row.source.turn}/>}
                path={locate(listing,path)} written={!!carried||row.writes.includes(path)||confirmed.includes(path)}
                openVersion={open} open={()=>open(locate(listing,path))} workspace={workspaceId} agentId={agentId}
                source={carried?{...row.source,turn:carried[0]}:row.source} theme={theme} layout={layout}/>
            </View>
          })}
          </View>}
          {partial&&<View style={{backgroundColor:v.soft,padding:14,borderRadius:12,flexDirection:"row",alignItems:"center",gap:12,flexWrap:"wrap"}}>
            <View style={{flex:1,minWidth:145,gap:5}}>
              <Text style={{color:v.ink,fontSize:uiSize(theme,15),fontWeight:"600"}}>{tr("还差","Remaining")}{missing.join("、")} {tr("文件","Files")}</Text>
              <Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,13),lineHeight:leading(theme,20)}}>{tr("已保存","Saved")}{saved.length} {tr("份，继续时将保留原件。","files. Originals will be kept.")}</Text>
            </View>
            <Pressable disabled={loading} accessibilityRole="button" onPress={continueWork} style={{borderRadius:9,paddingVertical:10,paddingHorizontal:15,backgroundColor:v.accent}}>
             <Text style={{color:v.onAccent,fontWeight:"600",fontSize:uiSize(theme,14)}}>{tr("继续任务","Resume task")}</Text>
            </Pressable>
          </View>}
          {row&&paths.length>0&&!!row.inputs.length&&<View style={{flexDirection:"row",alignItems:"center",gap:8,flexWrap:"wrap",paddingTop:4}}>
            <Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{tr("引用","Quote")}</Text>
            {(task?.paths??row.inputs).map(path=><Pressable key={path} accessibilityRole="button" accessibilityLabel={tr("核对引用 ","Verify reference ")+locate(listing,path)} onPress={()=>open(locate(listing,path))} style={{maxWidth:"100%",flexDirection:"row",alignItems:"center",gap:5,paddingVertical:5,paddingHorizontal:8,borderRadius:7,backgroundColor:v.soft}}>
              <Icon name="Paperclip" size={12} color={c.foregroundMuted}/>
              <Text style={{color:v.emphasis,fontSize:uiSize(theme,13),flexShrink:1}} numberOfLines={1}>{locate(listing,path)}</Text>
            </Pressable>)}
          </View>}
          {row &&
            office.filter(spec=>!confirmed.includes(spec.name)).map((spec) => (
              <OfficeProposal
                key={spec.name}
                {...{
                  spec,
                  workspace: workspaceId,
                  source: row.source,
                  agentId,
                  theme,
                  layout,
                  open: () => open(spec.name),
                }}
              />
            ))}
          {[...new Set(proposals.map(p=>p.path))].map(path=>{
            const group=proposals.filter(p=>p.path===path);
            return button(tr("审阅修改 · ","Review edits · ")+group.length+tr(" 项 · "," items · ")+path,()=>open(path,group));
          })}
        </>
      )}
      {!!message && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: c.foregroundMuted, fontSize:uiSize(theme,13) }}
        >
          {message}
        </Text>
      )}
    </View>
  );
}
