import {registerSchedules} from "./server/schedule";
import {registerRecall} from "./server/recall";
import {attachmentHistory} from "./server/attachment-history";
import {sentKey,readUpload,uploadHistory} from "./shared/attachment";
import {uploader,previewChunk} from "./server/upload";
import {uploadRpc} from "./shared/upload";
import {registerSections} from "./server/sections";
import {registerReview} from "./server/review";
import {excerptRpc,excerpt} from "./shared/excerpt";
import {randomUUID as excerptId} from "node:crypto";
import {locations} from "./server/locations";
import {catalogRpc} from "./shared/catalog";
import {catalog} from "./server/catalog";
import {locateRpc} from "./shared/locate";
import {readDocument} from "./server/work-read";
import {registerRewrite} from "./server/rewrite";
import {registerMerge} from "./server/merge";
import { versionDiffRpc } from "./shared/version-diff";
import { compareVersions } from "./server/version-diff";
import { registerDrafts } from "./server/draft";
import { registerFreeOffice } from "./server/free-office";
import { capabilityObserver } from "./server/capability";
import { registerInventory } from "./server/plugin-inventory";
import { registerRead } from "./server/work-read";
import { registerWordReview } from "./server/word-review";
import { registerSheetEditor } from "./server/sheet-edit";
import { registerOffice } from "./server/office-service";
import { registerModelCheck } from "./server/model-check";
import { registerSearch } from "./server/search-service";
import { runtimeRpc } from "./shared/setup";
import { installed } from "./server/runtime";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { homedir } from "node:os";
import { join } from "node:path";
import { archive, inspect, readCurrent } from "./server/archive";
import { inspectRpc, currentRpc, historyRpc, copyRpc } from "./shared/archive";
import { outputs } from "./shared/outputs";
export default function contribute(server: PluginServerContext) {
  server.handle(excerptRpc,async({query})=>{
    const item=excerpt(query,excerptId(),"https://app.paseo.sh/");
    return {items:item?[item]:[]};
  });
  server.handle(catalogRpc,async({workspace},{paseo})=>{
    const dir=(await paseo.workspaces.ref(workspace).refresh())?.workspaceDirectory;
    if(!dir)throw Error("工作区不可用");
    const list=await catalog(dir);
    return {...list,...await locations(home,workspace,dir,list.paths).catch(()=>({moves:{},ids:{}}))};
  });
  registerModelCheck(server);
  registerMerge(server);
  registerRewrite(server);
  server.handle(runtimeRpc, async () => installed());
  const home=process.env.PASEO_HOME || join(homedir(), ".paseo");
  server.handle(uploadRpc,uploader(home));
  server.handle(uploadHistory,async({workspace,agent},{paseo})=>{
    const a=(await paseo.agents.ref(agent).refresh())?.agent;
    if(!a||a.workspaceId!==workspace||a.background)throw Error("Unavailable");
    return attachmentHistory(home,agent);
  });
  server.handle(readUpload,async({workspace,agent,id,offset,seq},{paseo})=>{
    const handle=paseo.agents.ref(agent);
    const a=(await handle.refresh())?.agent;
    if(!a||a.workspaceId!==workspace||a.background)throw Error("Unavailable");
    const files=seq===undefined?handle.metadata?.[sentKey]:attachmentHistory(home,agent,seq)[0]?.files.filter(f=>f.id===id);
    return previewChunk(home,files,id,offset);
  });
  const access = archive(home);
  registerReview(server,access);
  registerSections(server);
  registerDrafts(server,home);
  server.handle(inspectRpc, async ({ workspace, path }, { paseo }) => {
    const dir = (await paseo.workspaces.ref(workspace).refresh())
      ?.workspaceDirectory;
    if (!dir) throw Error("无法确认工作区");
    return inspect(dir, path, true);
  });
  server.handle(locateRpc,async({workspace,path,locations},{paseo})=>{
    const dir=(await paseo.workspaces.ref(workspace).refresh())?.workspaceDirectory;
    if(!dir)throw Error("工作区不可用");
    const page=await readDocument(dir,{path,limit:40,offset:0},undefined,"compare");
    const map=new Map(page.items.map(item=>[item.location,item.text]));
    return locations.map(location=>{
      const raw=map.get(location);
      if(raw===undefined)throw Error("未找到该位置");
      const cell=/\.xlsx$/i.test(path)?JSON.parse(raw):null;
      return {location,text:cell?String(cell.formula?"="+cell.formula:cell.value):raw};
    });
  });
  server.handle(versionDiffRpc, async ({workspace,before,after},{paseo})=>{
    const dir=(await paseo.workspaces.ref(workspace).refresh())?.workspaceDirectory;
    if(!dir)throw Error("无法确认工作区");
    return compareVersions(dir,before,after);
  });
  server.handle(currentRpc, async ({ workspace, path }, { paseo }) => {
    const dir = (await paseo.workspaces.ref(workspace).refresh())
      ?.workspaceDirectory;
    if (!dir) throw Error("无法确认工作区");
    return new Uint8Array(await readCurrent(dir, path));
  });
  server.handle(
    historyRpc,
    async ({ workspace, path, save, mode }, { paseo }) => {
      const dir = (await paseo.workspaces.ref(workspace).refresh())
        ?.workspaceDirectory;
      if (!dir) throw Error("无法确认工作区");
      const data = await access(
        workspace,
        dir,
        path,
        mode ?? (save ? "save" : "list"),
      );
      return { rows: data.rows, paused: data.paused ?? false };
    },
  );
  server.handle(copyRpc, async ({ workspace, path, id }, { paseo }) => {
    const dir = (await paseo.workspaces.ref(workspace).refresh())
      ?.workspaceDirectory;
    if (!dir) throw Error("无法确认工作区");
    const result = await access(workspace, dir, path, "copy", undefined, id);
    if (!result.bytes) throw Error("版本不存在");
    return new Uint8Array(result.bytes);
  });
  registerInventory(server);
  const observer=capabilityObserver(server);
  const stop = registerSearch(server);
  const stopRecall=registerRecall(server);
  const stopSchedules=registerSchedules(server);
  registerSheetEditor(server);
  registerWordReview(server);
  registerFreeOffice(server);
  const offOffice = registerOffice(server);
  const offRead = registerRead(server);
  const offObserve=observer.finish();
  const off = server.addHook(
    "agent.turn.after",
    async ({ agent, turnId }, { paseo }) => {
      if (!turnId || !agent.workspaceId || agent.background) return;
      const w = agent.workspaceId;
      const dir = (await paseo.workspaces.ref(w).refresh())?.workspaceDirectory;
      if (!dir || dir !== agent.cwd) return;
      const page = await paseo.agents.ref(agent.id).timeline.refetch({
        direction: "tail",
        limit: 1,
        wholeTurns: true,
        projection: "projected",
      });
      if (
        page.error ||
        page.gap ||
        page.staleCursor ||
        page.agentId !== agent.id
      )
        return;
      const events = page.entries
        .filter(
          (e) =>
            e.turnId === turnId &&
            e.seqStart >= (page.activeSegmentStartSeq ?? 0) &&
            !page.retirements?.some(
              (r) => e.seqEnd >= r.retireFromSeq && e.seqStart < r.seq,
            ),
        )
        .sort((a, b) => b.seqStart - a.seqStart);
      for (const path of outputs(events, dir)) {
        try {
          await access(w, dir, path, "auto", { agent: agent.id, turn: turnId });
        } catch {
          console.warn("Folio 未能保存回合结束时的文件版本");
        }
      }
    },
  );
  return () => {
    offObserve();
    observer.close();
    stop();
    stopRecall();
    stopSchedules();
    offOffice();
    offRead();
    off();
  };
}
