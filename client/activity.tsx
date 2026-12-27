import {tr} from "./lang";
import {documentTarget} from "./reader-target";
import {uiSize} from "./visual";
import {parseRun,runKey} from "../shared/work-run";
import {locate} from "./locations";
import {catalogRpc} from "../shared/catalog";
import {useRpc,useWorkspaceLayout} from "@getpaseo/plugin/client";
import { palette } from "./visual";
import { Icon } from "@getpaseo/plugin/client/ui";
import { turns, withRecordedWrites } from "./turns";
import { FileLine, Collect, records } from "./results";
import React, { useState, useEffect } from "react";
import { View, Text, Pressable } from "react-native";
import {
  useAgents,
  useAgent,
  useWorkspace,
  usePaseo,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
type PaseoAgentQueueState = Parameters<Parameters<ReturnType<ReturnType<typeof usePaseo>["agents"]["ref"]>["queue"]["subscribe"]>[0]>[0];

type Props = Pick<PluginScreenProps, "host" | "theme" | "navigation"> & {
  term: string;folder?:string;
};
export function Activity(props: Props) {
  const agents = useAgents({
    where: (a) =>
      a.hostId === props.host.id && (!props.folder||a.workspaceId===props.folder) &&
      !a.background &&
      [a.title, a.provider, a.cwd].some((t) =>
        t?.toLocaleLowerCase().includes(props.term),
      ),
    orderBy: ["lastActivityAt", "desc"],
  });
  return (
    <View style={{backgroundColor:props.theme.colors.surface0,borderWidth:1,borderRadius:16,borderColor:palette(props.theme.colors).line,overflow:"hidden"}}>
      {!agents.length && (
        <Text
          style={{
            paddingVertical:34,paddingHorizontal:18,textAlign:"center",fontSize:uiSize(props.theme,14),
            color: props.theme.colors.foregroundMuted,
          }}
        >
          {props.term
            ? tr("没有匹配的任务","No matching tasks")
            : tr("这里会保留最近的任务，方便你随时接着做。","Your recent tasks will appear here.")}
        </Text>
      )}
      {agents.map((a) => (
        <Task key={a.key} {...props} entity={a} />
      ))}
    </View>
  );
}
function Task({
  entity,
  theme,
  host,
  navigation,
}: Props & { entity: Parameters<typeof useAgent>[0] }) {
  const a = useAgent(entity),
    c = theme.colors;
  const [expanded, toggle] = useState(false);
  const meta=useWorkspace(a?.workspaceId??"",w=>w.hostId===host.id?w.metadata:undefined);
  if (!a || a.hostId !== host.id) return null;
  const closed = a.status === "closed";
  const status =
    closed ? tr("已关闭 · 历史","Closed · History")
      : a.status === "error"
      ? tr("执行失败","Failed")
      : a.attentionReason === "permission"
        ? tr("等待批准","Awaiting approval")
        : a.status === "running"
          ? tr("执行中","Running")
          : a.status === "initializing"
            ? tr("启动中","Starting")
            : meta&&parseRun(meta[runKey(a.id)])?.remaining?.length?tr("部分完成","Partially complete")
            : a.attentionReason === "finished"
              ? tr("已结束","Ended")
              : tr("可继续","Ready to resume");
  const v=palette(c);
  return (
    <View style={{paddingHorizontal:17,paddingVertical:17,borderBottomWidth:1,borderColor:v.line,gap:10}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:11}}>
        <View style={{width:32,height:32,alignItems:"center",justifyContent:"center",backgroundColor:v.tint,borderRadius:8}}>
          <Icon name="MessageSquare" size={17} color={v.ink}/>
        </View>
        <Pressable accessibilityRole="button" onPress={()=>navigation?navigation.openAgent({agentId:a.id,serverId:host.id}):toggle(!expanded)} style={{flex:1,minWidth:0,gap:5}}>
          <Text numberOfLines={2} style={{color:c.foreground,fontSize:uiSize(theme,14),fontWeight:"600"}}>{a.title||a.provider}</Text>
          <Text numberOfLines={1} style={{color:c.foregroundMuted,fontSize:uiSize(theme,12)}}>{a.cwd.split(/[\/]/).pop()} · {status} · {new Date(a.lastActivityAt).toLocaleString(tr("zh-CN","en-US"),{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false})}</Text>
          
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>toggle(!expanded)} style={{padding:10,flexDirection:"row",alignItems:"center",gap:4}}><Text style={{fontSize:uiSize(theme,13),color:c.foregroundMuted}}>{expanded?tr("收起","Collapse"):tr("查看请求","View request")}</Text><Icon name={expanded?"ChevronUp":"ChevronDown"} size={15} color={c.foregroundMuted}/></Pressable>
        {navigation && <Pressable accessibilityRole="button" accessibilityLabel={closed?tr("查看历史对话","View chat history"):a.status==="error"?tr("返回对话查看错误","Open chat to see error"):tr("打开对话","Open chat")}
          onPress={()=>navigation.openAgent({agentId:a.id,serverId:host.id})}
          style={({pressed})=>({width:34,height:34,borderRadius:7,alignItems:"center",justifyContent:"center",backgroundColor:pressed?v.tint:c.surface1})}>
          <Icon name="ArrowRight" size={17} color={v.ink}/>
        </Pressable>}
      </View>
      <RecentLinks id={a.workspaceId} agent={a.id} {...{theme,host,navigation}} live={a.status==="running"||a.status==="initializing"}/>
      {expanded && (
        <Detail
          key={a.id + a.lastActivityAt}
          id={a.id}
          workspace={a.workspaceId}
          cwd={a.cwd}
          closed={closed}
          theme={theme}
          navigate={() =>
            navigation?.openWorkspace({
              workspaceId: a.workspaceId,
              serverId: host.id,
            })
          }
        />
      )}
    </View>
  );
}
function Detail({
  cwd,
  closed,
  id,
  workspace,
  theme,
  navigate,
}: {
  cwd: string;
  closed: boolean;
  navigate: () => void;
  id: string;
  workspace: string;
  theme: Props["theme"];
}) {
  const directory = useWorkspace(workspace, (w) => w.directory);
  const workspaceMeta = useWorkspace(workspace, (w) => w.metadata);
  const api = usePaseo(),
    c = theme.colors;
  const [queue, setQueue] = useState<PaseoAgentQueueState | null>(null),
    [problem, setProblem] = useState(""),
    [choice, choose] = useState(""),
    [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<ReturnType<typeof turns>>([]);
  const [selected, select] = useState<number>();
  const [limit, extend] = useState(80);
  const [more, setMore] = useState(false);
  const display = directory === cwd && workspaceMeta ? withRecordedWrites(history, records(workspaceMeta), id) : history;
  const files = display.find((h) => h.source.turn === selected) ?? display[0];
  const [issue, report] = useState("");
  const muted = { color: c.foregroundMuted, fontSize:uiSize(theme,13) };
  useEffect(() => {
    let live = true;
    const agent = api.agents.ref(id);
    if (closed) { setQueue(null); setProblem(""); }
    const unsub = closed ? () => {} : agent.queue.subscribe(
      (q) => {
        if (live) {
          setQueue(q);
          setProblem("");
        }
      },
      {
        onError: () => {
          if (live) setProblem(tr("队列暂不可用","Queue unavailable"));
        },
      },
    );
    report("");
    agent.timeline
      .refetch({ direction: "tail", limit, projection: "projected" })
      .then((page) => {
        if (!live) return;
        if (page.error || page.agentId !== id || page.gap || page.staleCursor)
          throw Error();
        const entries = page.entries
          .filter(
            (e) =>
              e.seqStart >= (page.activeSegmentStartSeq ?? 0) &&
              !page.retirements?.some(
                (r) => e.seqEnd >= r.retireFromSeq && e.seqStart < r.seq,
              ),
          )
          .sort((a, b) => b.seqStart - a.seqStart);
        const rows = turns(entries, cwd, directory === cwd);
        setHistory(rows);
        setMore(page.entries.length >= limit);
        if (!rows.length) report(tr("当前记录中未找到请求","Request not found in current records"));
      })
      .catch(() => {
        if (live) report(tr("暂时无法读取文件记录","File activity unavailable"));
      });
    return () => {
      live = false;
      unsub();
    };
  }, [api, id, cwd, directory, limit, closed]);
  return (
    <View
      style={{
        gap: 16,
        padding: 18,
        borderRadius: 12,
        backgroundColor: c.surface1,
      }}
    >
      {history.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text style={muted}>{tr("本次会话 · 已载入","This session · Loaded")} {history.length} {tr("条请求","requests")}</Text>
          {display.map((h, i) => (
            <Pressable
              key={h.source.turn}
              accessibilityRole="button"
              accessibilityState={{ selected: h === files }}
              onPress={() => select(h.source.turn)}
              style={{
                padding: 10,
                borderRadius: 8,
                backgroundColor: h === files ? c.surface2 : "transparent",
                gap: 4,
              }}
            >
              <Text style={muted}>
                {i === 0 ? tr("最近请求","Recent requests") : tr("较早请求","Earlier requests")}　·　{h.writes.length}{" "}
                {tr("个写入或收录成果","outputs saved or tracked")}{h.source.parent ? tr("　·　续改","　· Revised") : ""}
              </Text>
              <Text
                numberOfLines={2}
                style={{
                  color: c.foreground,
                  fontSize:uiSize(theme,14),
                  fontWeight: h === files ? "600" : "400",
                }}
              >
                {h.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {more &&
        (limit < 500 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => extend(Math.min(500, limit * 2))}
          >
            <Text style={muted}>{tr("载入更早的请求","Load earlier requests")}</Text>
          </Pressable>
        ) : (
          <Text style={muted}>{tr("仅显示最近 500 条事件中的请求","Showing requests from the latest 500 events")}</Text>
        ))}
      {files && files.writes.length > 0 && (
        <Text style={muted}>
          {files.updated.length
            ? tr("后续请求再次写入了 ","A later request also wrote to ") + files.updated.join("、") + "。"
            : ""}
          {tr("打开的是当前文件，未保存历史副本。","Opens the current file. No previous copy saved.")}</Text>
      )}
      {files && files.writes.length > 0 && (
        <Collect
          paths={files.writes}
          source={files.source}
          workspace={workspace}
          agent={id}
          theme={theme}
        />
      )}
      {files &&
        (["writes", "inputs", "links"] as const).map((k) =>
          (k === "writes" && !files.writes.length) ||
          (k === "links" &&
            files.writes.length &&
            !files.links.length) ? null : (
            <View key={k} style={{ gap: 6 }}>
              <Text style={muted}>
                {k === "writes"
                  ? tr("工具写入或已收录成果","Files written or tracked")
                  : k === "inputs"
                    ? tr("本轮请求引用","References for this request")
                    : tr("回复中的文件链接","Files linked in the reply")}
              </Text>
              {!files[k].length && <Text style={muted}>{tr("未识别到文件","No files detected")}</Text>}
              {files[k].map((path) => (
                <FileLine
                  key={JSON.stringify([files.source.turn, path])}
                  origin={k}
                  source={files.source}
                  workspace={workspace}
                  theme={theme}
                  agent={id}
                  path={path}
                  navigate={navigate}
                />
              ))}
            </View>
          ),
        )}
      {!!issue && <Text style={muted}>{issue}</Text>}
      <Text style={muted}>
        {closed ? tr("会话已关闭，仅查看历史请求","Closed session · History only") : problem ||
          (queue
            ? (queue.held ? tr("队列暂停","Queue paused") : tr("待发送消息","Queued messages")) +
              " · " +
              queue.items.length
            : tr("正在读取队列…","Loading queue…"))}
      </Text>
      {!closed && queue?.items.map((item) => (
        <View key={item.id} style={{ gap: 6 }}>
          <Text numberOfLines={2} style={{ color: c.foreground }}>
            {item.text}
          </Text>
          {item.state === "queued" && (
            <Pressable
              disabled={busy}
              onPress={async () => {
                if (choice !== item.id) {
                  choose(item.id);
                  return;
                }
                setBusy(true);
                try {
                  const result = await api.agents
                    .ref(id)
                    .queue.withdraw(item.id);
                  if (!result.withdrawn) setProblem(tr("未能撤回，请核对对话","Could not withdraw. Check the chat."));
                } catch {
                  setProblem(tr("撤回状态未知，请核对对话","Status unknown. Check the chat."));
                } finally {
                  choose("");
                  setBusy(false);
                }
              }}
            >
              <Text style={muted}>
                {choice === item.id ? tr("确认撤回","Confirm withdrawal") : tr("撤回","Withdraw")}
              </Text>
            </Pressable>
          )}
          {choice === item.id && (
            <Pressable onPress={() => choose("")}>
              <Text style={muted}>{tr("取消","Cancel")}</Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

function RecentLinks({id,agent,host,theme,navigation,live}:Omit<Props,"term">&{id:string;agent:string;live:boolean}){
 const w=useWorkspace(id),layout=useWorkspaceLayout(id),list=useRpc(catalogRpc),v=palette(theme.colors);
 const [problem,fail]=useState(false);
 if(!w||w.hostId!==host.id)return null;
 const run=parseRun(w.metadata[runKey(agent)]);
 const paths=[...new Set(records(w.metadata).filter(r=>r.agent===agent&&r.origin==="writes").sort((a,b)=>b.at-a.at).map(r=>r.path))];
 if(!paths.length)return null;
 async function open(p:string){
  try{
   const data=await list({workspace:id});
   layout.open(documentTarget(locate(data,p)),{placement:{type:"focused"}});
   navigation?.openWorkspace({workspaceId:id,serverId:host.id});
  }catch{fail(true)}
 }
 return <View style={{flexDirection:"row",flexWrap:"wrap",gap:8,alignItems:"center",paddingLeft:5}}>
  {paths.slice(0,4).map(p=><Pressable key={p} accessibilityRole="button" accessibilityLabel={tr("打开最近成果 ","Open latest output ")+p} onPress={()=>void open(p)} style={{backgroundColor:v.canvas,borderRadius:8,padding:9,flexDirection:"row",gap:7,alignItems:"center",maxWidth:"100%"}}>
    <Icon name={/xlsx$/.test(p)?"Table2":"FileText"} size={15} color={v.emphasis}/>
    <Text style={{fontSize:uiSize(theme,13),color:v.ink,flexShrink:1}} numberOfLines={1}>{p}</Text>
  </Pressable>)}
  {!live&&!!run?.remaining?.length&&<Text style={{color:v.emphasis,fontSize:uiSize(theme,13)}}>{tr("还差","Remaining")}{run.remaining.join("、")}</Text>}
  {problem&&<Text style={{color:theme.colors.statusDanger}}>{tr("请在资料库中核对文件。","Check the file in Library.")}</Text>}
 </View>
}
