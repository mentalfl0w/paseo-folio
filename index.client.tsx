import {tr} from "./client/lang";
import {english,bindLanguage} from "./client/lang";
import {localizedTemplates,templateText} from "./client/commands";
import {z as readerSchema} from "zod";
import {ReaderPanel} from "./client/reader-panel";
import {AnswerActions} from "./client/answer-actions";
import {excerptRpc,sourceId} from "./shared/excerpt";
import {Commands,Conversations} from "./client/folder-nav";
import {panels} from "./shared/preview";
import {Compatibility} from "./client/compat";
import {CompactFooter,OfficeInput} from "./client/office-controls";
import {addToolActivity} from "./client/tool-activity";
import {bindOffice} from "./client/display";
import {addTaskBubble} from "./client/task-bubble";
import { folioIcon } from "./client/brand";
import { Welcome } from "./client/setup";
import { first } from "./client/readiness";
import { Protection } from "./client/protection-panel";
import { OfficePanel } from "./client/office";
import { FolderChoice } from "./client/start";
import { ReplyReview } from "./client/reply-review";
import { Home, Insert } from "./client/tasks";

import { DocumentPanel } from "./client/document";

import React, { useSyncExternalStore } from "react";
import { Alert } from "react-native";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";

export default function contribute(client: PluginClientContext) {
  bindLanguage(client);
  const controller = client.sidebarView;
  bindOffice(controller);
  const taskBubble=addTaskBubble(client);
  const removeTools=addToolActivity(client);
  const setup = client.addScreen({
    id: "setup",
    title: "Folio",
    Component: Welcome,
  });
  const home = client.addScreen({
    id: "home",
    title: tr("Folio  ·  工作台","Folio  ·  Workspace"),
    Component: function WorkspaceHome(props) {
      const office=useOfficeMode();
      return <Home {...props} sidebar={office&&props.layout.platform==="web"}/>;
    },
  });
  function useOfficeMode() {
    return useSyncExternalStore(
      (fn) => controller.subscribe(fn),
      () => controller.isActive("office"),
    );
  }
  const launcher = client.addSidebarHeaderItem({
    id: "home-link",
    title: "Folio",
    Component: function OverviewLink(props) {
      return useOfficeMode()?<Commands {...props}/>:null;
    },
  });
  const actions=client.addChatFooterItem({id:"answer-actions",Component:function Actions(props){
    const active=useOfficeMode();
    return active?<AnswerActions key={props.agentId} {...props}/>:null;
  }});
  const replyReview = client.addChatFooterItem({
    id: "reply-document-review",
    Component: function OfficeReplyReview(props) {
      return useOfficeMode() ? <ReplyReview {...props} /> : null;
    },
  });
  const favorite = client.addNewWorkspaceItem({
    id: "folio-favorite",
    Component: function FavoriteItem(props) {
      return useOfficeMode() ? (
        <FolderChoice key={props.host.id} {...props} />
      ) : null;
    },
  });
  const excerpts=client.addAttachmentSource({id:sourceId,title:tr("引用文字","Quote"),icon:"Quote",pickerTitle:tr("引用文字","Quote"),searchPlaceholder:tr("粘贴要引用的原文","Paste text to quote"),search:excerptRpc});
  const shortcuts=localizedTemplates(english()).map(t=>client.addSlashCommand({
    context:"agent",name:t.name,description:t.title+tr("（放入草稿）"," (insert in draft)"),argumentHint:tr("补充要求","Instructions"),
    onSubmit({composers,agent,args}){
      const list=composers({agentId:agent.id});
      if(list.length!==1)throw Error(tr("请先打开目标对话。","Open the target chat first."));
      const input=list[0];
      const original="/"+t.name+(args?" "+args:"");
      const pending=input.prompt;
      try{
        const text=templateText(t,args,english());
        input.setPrompt(!pending||pending.trim()===original.trim()?text:pending+"\n\n"+text);
        void input.focus().catch(()=>{});
      }catch(e){if(!pending)input.setPrompt(original);throw e}
    }
  }));
  const inputControl=client.addComposerPillItem({
    title:tr("办公工具","Office tools"),id:"file-reference",
    Component:function QuickFile(props){
      const active=useOfficeMode();
      return active?<OfficeInput key={JSON.stringify([props.host.id,props.workspaceId,props.agentId])} {...props}/>:null;
    },
  });
  const composerItem = client.addComposerPillItem({
    title: tr("插入引用","Insert quote"),
    id: "insert",
    Component: Insert,
  });
  const compat=client.addFilePanel({id:"compatible",title:tr("Folio 兼容预览","Folio compatibility preview"),icon:"FileText",files:{extensions:panels.compatible},minWidth:320,Component:Compatibility});
  const guard = client.addFilePanel({
    id: "protection",
    title: tr("Folio 文件保护","Folio file protection"),
    icon: "FileText",
    files: { extensions: ["md", "txt", "csv"] },
    minWidth: 320,
    Component: Protection,
  });
  const officeFiles = client.addFilePanel({
    id: "office-files",
    title: tr("Folio 预览","Folio preview"),
    icon: "FileText",
    files: { extensions: panels.office },
    minWidth: 320,
    Component: OfficePanel,
  });
  const reader=client.addWorkspacePanel({
    id:"reader",title:tr("Folio 阅读","Folio reading"),icon:"FileText",locations:["workspace"],
    params:readerSchema.object({review:readerSchema.literal("word").optional(),chat:readerSchema.string().optional(),path:readerSchema.string().min(1).max(1024),lineStart:readerSchema.number().int().positive().optional()}),
    identity:({path})=>path,Component:ReaderPanel,
  });
  const panel = client.addFilePanel({
    id: "word",
    title: tr("Folio 审阅","Folio review"),
    icon: "FileText",
    files: { extensions: panels.word },
    minWidth: 510,
    Component: DocumentPanel,
  });
  function Toggle({
    host,theme,
    openScreen,
  }: import("@getpaseo/plugin/client").PluginSidebarItemProps) {
    const active = useOfficeMode();
    if(active)return <CompactFooter theme={theme} exit={()=>{void controller.toggle("office").catch(()=>Alert.alert(tr("无法切换模式","Could not switch modes")));}}/>;
    return (
      <SidebarRow
        icon={folioIcon}
        label={tr("办公模式","Office mode")}
        onPress={() => {
          controller
            .toggle("office")
            .then(() => {
              openScreen({ screenId: first(host.id) ? "setup" : "home" });
            })
            .catch(() => Alert.alert(tr("无法切换模式","Could not switch modes")));
        }}
      />
    );
  }
  const remove = client.addSidebarView({
    id: "office",
    title: tr("办公","Office"),
    Component: Conversations,
  });
  const header = client.addSidebarFooterItem({
    id: "mode",
    title: "Paseo Folio",
    Component: Toggle,
  });
  return () => {
    setup();
    header();
    favorite();
    excerpts();
    shortcuts.forEach(stop=>stop());
    inputControl();
    composerItem();
    replyReview();
    actions();
    taskBubble();
    removeTools();
    launcher();
    home();

    guard();
    compat();
    officeFiles();
    reader();
    panel();
    remove();
  };
}
