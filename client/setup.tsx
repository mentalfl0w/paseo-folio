import {choicesFor,discover} from "./discovery";
import {tr} from "./lang";
import {uiSize,leading} from "./visual";
import { setDefault } from "./model-preference";
import {useDefaultModel} from "./model-manager";
import { palette } from "./visual";
import { Icon } from "@getpaseo/plugin/client/ui";
import { DefaultSummary, ModelManager } from "./model-manager";

import { folioIcon } from "./brand";
import React, { useState, useEffect } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import {
  usePaseo,
  useRpc,
  useWorkspaces,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
import { runtimeRpc } from "../shared/setup";
import { available, finish, models, state, type Provider } from "./readiness";
import { renderer } from "./renderer";
import { officeRenderer } from "./office-renderer";
import { pdfRenderer } from "./pdf-renderer";
import { localVersions } from "./versions";
type Base = Pick<PluginScreenProps, "host" | "theme">;
const names: Record<string, string> = {
  codex: "Codex",
  omp: "OMP",
  opencode: "OpenCode",
};
export function Readiness({ theme, host, start }: Base & {start?:()=>void}) {
  const c = theme.colors, v=palette(c),
    api = usePaseo(),
    probe = useRpc(runtimeRpc);
  const [providers, set] = useState<Provider[]>([]),
    [revision, retry] = useState(0),
    [loading, wait] = useState(true),
    [error, fail] = useState(false),
    [found, detect] = useState<string[]>(),
    [more, expand] = useState(false),
    [active, select] = useState(""),
    [storage, store] = useState<boolean>();
  const [diagnostics,setDiagnostics]=useState(false);
  useEffect(() => {
    let live = true;
    wait(true);
    fail(false);
    detect(undefined);
    store(undefined);
    set([]);
    const timer = setTimeout(() => {
      if (live) {
        wait(false);
        fail(true);
      }
    }, 35000);
    probe({})
      .then((v) => {
        if (live) detect(v);
      })
      .catch(() => {});
    localVersions
      .read("folio-setup-check")
      .then(() => {
        if (live) store(true);
      })
      .catch(() => {
        if (live) store(false);
      });
    (async () => {
      try {
        if (revision) await api.providers.refresh();
        const entries=await discover(api.providers,()=>live);
        if (live) {
          set(entries);
          fail(false);
        }
      } catch {
        if (live) fail(true);
      } finally {
        clearTimeout(timer);
        if (live) wait(false);
      }
    })();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [host.id, revision, api]);
  const ready = providers.filter(available);
  const muted = { fontSize:uiSize(theme,13), lineHeight:leading(theme,20), color: c.foregroundMuted };
  const normal = {
    fontSize:uiSize(theme,15),
    lineHeight:leading(theme,22),
    color: c.foreground,
    fontWeight: "600" as const,
  };
  const section = {
    borderWidth: 1,
    borderColor: v.line,
    borderRadius: 16,
    backgroundColor:c.surface0,
    padding: 18,
    gap: 10,
  };
  const line = { flexWrap:"wrap" as const,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 10,
    justifyContent: "space-between" as const,
  };
  const bundled = [
    renderer && "Word",
    officeRenderer && "Excel、PowerPoint",
    pdfRenderer && "PDF",
  ].filter(Boolean);
  const pref=useDefaultModel(host.id);
  const [choice,choose]=useState<{provider:string;model:string}>();
  if(start){
    const selected=choice??pref;
    const choices=choicesFor(ready);
    const current=choices.find(x=>x.provider===selected?.provider&&x.model===selected?.model)??(!selected&&choices.length===1?choices[0]:undefined);
    return <View style={{...section,padding:20,borderRadius:16,gap:16}}>
      <View style={line}><Text style={{...normal,fontSize:uiSize(theme,17)}}>{tr("选择常用助手","Choose your default agent")}</Text>
        <Pressable accessibilityRole="button" disabled={loading} onPress={()=>retry(revision+1)}><Text style={{...muted,color:v.emphasis}}>{loading?tr("正在查找…","Checking…"):tr("重新检测","Check again")}</Text></Pressable>
      </View>
      {!loading&&!choices.length&&<Text style={muted}>{error?tr("助手列表暂不可用，请稍后重新检测。仍可先看文件。","Agent list unavailable. Check again or browse files for now."):tr("还没有可用助手。可以先查看文件，稍后在设置中连接助手。","No agent available. Browse files now or connect an agent in Settings.")}</Text>}
      {!!selected&&!current&&!loading&&choices.length>0&&<Text accessibilityLiveRegion="polite" style={muted}>{tr("上次的模型不可用。请选择其他模型，或先看文件。","Previous model unavailable. Choose another or browse files.")}</Text>}
      {!!choices.length&&<ScrollView nestedScrollEnabled style={{maxHeight:248}} contentContainerStyle={{gap:6}}>
        {choices.map(x=>{
          const checked=x===current;
          return <Pressable accessibilityRole="radio" accessibilityState={{checked}} key={JSON.stringify([x.provider,x.model])}
            onPress={()=>choose(x)} style={{...line,padding:13,borderRadius:11,borderWidth:1,borderColor:checked?v.accent:v.line,backgroundColor:checked?v.soft:c.surface0}}>
            <Icon name="Bot" size={21} color={v.emphasis}/>
            <View style={{flex:1,gap:2}}><Text style={normal}>{x.label}</Text><Text style={muted}>{x.name}</Text></View>
            <Icon name={checked?"CircleCheck":"Circle"} size={19} color={checked?v.accent:c.foregroundMuted}/>
          </Pressable>
        })}
      </ScrollView>}
      {!!choices.length&&<Text style={muted}>{tr("选择后可在首页切换。这里只检查模型列表，不会发送消息。","Switch agents on the home screen. Listing models sends no messages.")}</Text>}
      <Pressable accessibilityRole="button" disabled={!current||loading} onPress={()=>{
        if(!current||loading)return;
        setDefault(host.id,{provider:current.provider,model:current.model});start();
      }} style={{...line,justifyContent:"center",backgroundColor:v.accent,opacity:current&&!loading?1:0.5,padding:13,borderRadius:10}}>
        <Text style={{...normal,color:v.onAccent}}>{tr("进入工作台","Open workspace")}</Text><Icon name="ArrowRight" color={v.onAccent} size={17}/>
      </Pressable>
    </View>
  }
  return (
    <View style={{ gap: 14 }}>
      <View style={section}>
        <View style={line}>
          <View style={{flexDirection:"row",alignItems:"center",gap:7}}><Icon name="Bot" size={18} color={v.ink}/><Text style={normal}>{tr("选择助手","Choose agent")}</Text></View>
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => retry(revision + 1)}
          >
            <Text style={{...muted,color:v.ink}}>{loading ? tr("检测中…","Checking…") : tr("重新检测","Check again")}</Text>
          </Pressable>
        </View>
        <DefaultSummary {...{ theme, host, providers, loading }} />
        {error && (
          <Text style={muted}>
            {tr("未能读取主机助手，请检查连接后重试。仍可使用文件预览。","Check host connection. File previews are still available.")}</Text>
        )}
        {!loading && !error && !ready.length && (
          <Text style={muted}>
            {tr("暂无就绪助手。在主机上完成助手安装与登录，再到 Paseo\n            设置中启用对应助手。","Install an agent, sign in on the host and enable it in Paseo settings.")}</Text>
        )}
        {[
          ...ready,
          ...(more ? providers.filter((p) => !available(p)) : []),
        ].map((p) => {
          const options = models(p),
            id = p.provider,
            chosen = active === id;
          return (
            <View
              key={id}
              style={{
                gap: 8,
                paddingTop: 12,
                borderTopWidth: 1,
                borderColor: c.border,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: chosen }}
                onPress={() => select(chosen ? "" : id)}
                style={line}
              >
                <View style={{width:32,height:32,borderRadius:8,backgroundColor:v.tint,alignItems:"center",justifyContent:"center"}}><Icon name="Cpu" size={17} color={v.ink}/></View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={normal}>{p.label || names[id] || id}</Text>
                  <Text style={muted}>
                    {options.length && available(p)
                      ? options.length + tr(" 个可用选项",options.length===1?" available option":" available options")
                      : tr("查看接入说明","Setup instructions")}
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize:uiSize(theme,13),
                    color:
                      available(p) && options.length
                        ? "#238464"
                        : c.foregroundMuted,
                  }}
                >
                  {state(p)}　{chosen ? "−" : "＋"}
                </Text>
              </Pressable>
              {chosen && (
                <View
                  style={{
                    gap: 7,
                    padding: 12,
                    borderRadius: 8,
                    backgroundColor: c.surface2,
                  }}
                >
                  <ModelManager
                    key={host.id + "-" + id}
                    {...{ theme, host, provider: p }}
                  />
                  <Text style={muted}>
                    {p.enabled === false
                      ? tr("先在 Paseo 的主机设置中启用此助手，再重新检测。","Enable the agent in Paseo host settings, then check again.")
                      : !available(p)
                        ? tr("检查主机上的助手安装、登录和启动配置。","Check installation, sign-in and launch settings on the host.")
                        : !options.length
                          ? tr("主机未返回可选模型。打开该助手的新对话，在模型菜单中检查；若仍为空，请检查助手的登录及模型配置。","No models reported. Check the model menu in a new chat, then sign-in and model settings.")
                          : tr("在主机的 Paseo 助手设置中维护登录和模型配置。Folio 直接复用这些配置。","Folio uses your sign-in and model settings from Paseo.")}
                  </Text>
                </View>
              )}
            </View>
          );
        })}
        {providers.length > ready.length && (
          <Pressable accessibilityRole="button" onPress={() => expand(!more)} style={{minHeight:44,justifyContent:"center"}}>
            <Text style={muted}>
              {more
                ? tr("收起其他助手","Hide other agents")
                : tr("查看其他助手（","Other agents (") + (providers.length - ready.length) + tr("）",")")}
            </Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityState={{expanded:diagnostics}} onPress={()=>setDiagnostics(!diagnostics)} style={{minHeight:44,flexDirection:"row",gap:6,alignItems:"center"}}><Icon name={diagnostics?"ChevronUp":"ChevronDown"} size={15} color={v.ink}/><Text style={{fontSize:uiSize(theme,13),color:v.ink}}>{tr("检查连接","Check connection")}</Text></Pressable>
        {diagnostics && <View style={{gap:6,padding:10,backgroundColor:v.canvas,borderRadius:7}}>
        <Text style={muted}>
          {found === undefined
            ? loading
              ? tr("正在检查主机命令…","Checking host commands…")
              : tr("无法检查主机命令。","Could not check host commands.")
            : found.length
              ? tr("主机命令可见　","Commands detected　") + found.map((k) => names[k]).join("、")
              : tr("主机搜索路径中未找到 Codex、OpenCode 或 OMP。","No Codex, OpenCode or OMP in the host search path.")}{" "}
        </Text>
        {found?.includes("omp") &&
          !providers.some((p) => p.provider === "omp") && (
            <Text style={muted}>
              {tr("如需使用 OMP，请核对自定义助手配置。仅找到命令不能确认已接入。","For OMP, check custom agent settings. A detected command alone does not confirm integration.")}</Text>
          )}
        <Text style={muted}>
          {tr("模型目录检测不会发送消息。使用「测试模型连接」验证实际响应。","Listing models sends no messages. Test the connection to verify responses.")}</Text></View>}
      </View>
      <View style={section}>
        <View style={{flexDirection:"row",alignItems:"center",gap:7}}><Icon name="Files" size={18} color={v.ink}/><Text style={normal}>{tr("文件预览","File preview")}</Text></View>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:7}}>
          {bundled.flatMap(n=>String(n).split("、")).map(n=><View key={n} style={{flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:9,paddingVertical:8,borderRadius:6,backgroundColor:v.canvas}}><Icon name={n==="Excel"?"Table2":n==="PowerPoint"?"Presentation":"FileText"} size={16} color={n==="Excel"?"#208560":n==="Word"?"#467bd4":"#c15f41"}/><Text style={{fontSize:uiSize(theme,13),color:c.foreground}}>{n}</Text></View>)}
          {!bundled.length && <Text style={muted}>{tr("未检测到预览组件","No viewer found")}</Text>}
        </View>
        {(diagnostics||storage===false)&&<Text style={muted}>
          {tr("本地版本记录","Local history")}{storage === undefined
            ? tr("检查中","Checking")
            : storage
              ? tr("读取正常","Ready")
              : tr("暂不可用，请另存原件","Unavailable. Save a copy of the original.")}
        </Text>}
        <Text style={muted}>
          {tr("直接打开这些文件即可预览。也可以在「打开方式」中选择其他工具。","Open files directly to preview. Use Open with to choose other tools.")}</Text>
      </View>
    </View>
  );
}
export function Welcome({host,theme,openScreen}:PluginScreenProps){
 const c=theme.colors,v=palette(c);
 function go(files=false){
   finish(host.id);
   openScreen({screenId:"home",params:{section:files?"files":"home"}});
 }
 return <ScrollView style={{flex:1,backgroundColor:v.canvas}} contentContainerStyle={{alignItems:"center",justifyContent:"center",flexGrow:1,padding:18}}>
   <View style={{width:"100%",maxWidth:500,gap:18,paddingVertical:18}}>
     <View style={{alignItems:"center",gap:10}}>
       <Icon icon={folioIcon} size={40} color={v.emphasis}/>
       <Text style={{fontSize:uiSize(theme,27),fontWeight:"600",color:c.foreground}}>{tr("欢迎使用 Folio","Welcome to Folio")}</Text>
       <Text style={{fontSize:uiSize(theme,14),lineHeight:leading(theme,22),color:c.foregroundMuted,textAlign:"center"}}>{tr("先选择助手或直接浏览文件。进入后，点侧栏齿轮可测试连接。","Choose an agent or browse files. Test connections from the sidebar settings.")}</Text>
     </View>
     <Readiness key={host.id} theme={theme} host={host} start={()=>go()}/>
     <Pressable accessibilityRole="button" onPress={()=>go(true)} style={{flexDirection:"row",gap:12,alignItems:"center",padding:17,borderRadius:14,borderWidth:1,borderColor:v.line,backgroundColor:c.surface0}}>
       <Icon name="Files" color={v.emphasis} size={22}/>
       <View style={{flex:1,gap:5}}><Text style={{color:c.foreground,fontWeight:"600",fontSize:uiSize(theme,15)}}>{tr("先看文件","Browse files")}</Text>
       <Text style={{color:c.foregroundMuted,lineHeight:leading(theme,19),fontSize:uiSize(theme,13)}}>{tr("无需设置助手，可预览 Word、Excel、PPT 和 PDF。","Preview Word, Excel, PowerPoint and PDF files without an agent.")}</Text></View>
       <Icon name="ChevronRight" size={16} color={c.foregroundMuted}/>
     </Pressable>
     <Pressable accessibilityRole="button" onPress={()=>go()} style={{minHeight:44,justifyContent:"center",padding:8,alignSelf:"center"}}><Text style={{color:c.foregroundMuted,fontSize:uiSize(theme,14)}}>{tr("稍后设置","Set up later")}</Text></Pressable>
   </View>
 </ScrollView>
}
