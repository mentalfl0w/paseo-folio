import {previous} from "../shared/continuation";
import {sessionGuide} from "./session-guide";
import { currentRequest, requestSources, track } from "./work-run";
import { z } from "zod";
import {
  defineAgentTool,
  type PluginServerContext,
} from "@getpaseo/plugin/server";
import { open, link, unlink, realpath } from "node:fs/promises";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import {
  officeSpec,
  officeRequestText,
  officeProposals,
  officeRpc,
  type OfficeSpec,
} from "../shared/office-task";
import { readCurrent } from "./archive";
import { execute } from "./office-engine.js";
import { officePath } from "../shared/reply-files";
export interface OfficeProvider {
  execute(spec: OfficeSpec, source?: Uint8Array): Promise<Uint8Array>;
}
export async function writeOffice(
  dir: string,
  spec: OfficeSpec,
  provider: OfficeProvider = { execute },
) {
  // Never trust a model-supplied path or payload; validate both paths at every entry.
  const s = officeSpec.parse(spec),
    base = await realpath(dir);
  const source = "source" in s ? await readCurrent(base, s.source) : undefined;
  const data = await provider.execute(s, source);
  if (
    !(data instanceof Uint8Array) ||
    !data.length ||
    data.length > 5 * 1024 * 1024
  )
    throw Error("生成文件大小超限");
  const dest = join(base, s.name),
    temp = join(base, ".folio-" + randomUUID() + ".tmp");
  const handle = await open(temp, "wx", 0o600);
  try {
    await handle.writeFile(data);
    await handle.sync();
    await handle.close();
    if ((await realpath(dir)) !== base) throw Error("工作区已变化");
    // Atomic publication without clobbering existing files or links.
    await link(temp, dest);
  } finally {
    await handle.close().catch(() => {});
    await unlink(temp).catch(() => {});
  }
  return { path: s.name, size: data.length, sha256:createHash("sha256").update(data).digest("hex"), ...(source?{sourceSha256:createHash("sha256").update(source).digest("hex")}:{}) };
}
export function registerOffice(
  server: PluginServerContext,
  provider: OfficeProvider = { execute },
) {
  const inFlight = new Set<string>();
  const receipts=new Map<string,{spec:string;result:Awaited<ReturnType<typeof writeOffice>>}>();

  async function write(dir: string, spec: OfficeSpec) {
    const k = JSON.stringify([dir, spec.name]);
    if (inFlight.has(k) || inFlight.size >= 2)
      throw Error("Office 正在处理，请稍后重试");
    inFlight.add(k);
    try {
      return await writeOffice(dir, spec, provider);
    } finally {
      inFlight.delete(k);
    }
  }
  server.handle(
    officeRpc,
    async ({ workspace, agent, turn, spec }, { paseo }) => {
      const wr = paseo.workspaces.ref(workspace),
        w = await wr.refresh();
      const a = await paseo.agents.ref(agent).refresh();
      if (
        !w?.workspaceDirectory ||
        a?.agent.workspaceId !== workspace ||
        a.agent.cwd !== w.workspaceDirectory ||
        a.agent.status !== "idle" ||
        a.agent.background
      )
        throw Error("仅允许确认当前工作区已完成的任务方案");
      const page = await paseo.agents.ref(agent).timeline.refetch({
        direction: "tail",
        limit: 1,
        wholeTurns: true,
        projection: "projected",
      });
      if (page.error || page.gap || page.staleCursor || page.agentId !== agent)
        throw Error("无法核对当前回复");
      const entries = page.entries
        .filter(
          (e) =>
            e.seqStart >= (page.activeSegmentStartSeq ?? 0) &&
            !page.retirements?.some(
              (r) => e.seqEnd >= r.retireFromSeq && e.seqStart < r.seq,
            ),
        )
        .sort((a, b) => b.seqStart - a.seqStart);
      const user = entries.find((e) => e.item.type === "user_message");
      if (
        user?.seqStart !== turn ||
        !officeProposals(entries).some(
          (s) => JSON.stringify(s) === JSON.stringify(spec),
        )
      )
        throw Error("当前任务未提供此方案");
      const result = await write(w.workspaceDirectory, spec);
      // Record produced outputs as collected results, with direct provenance.
      const inputs = new Set<string>();
      if (user.item.type === "user_message") {
        for (const match of officeRequestText(user.item.text ?? "").matchAll(/["“]([^"”\n]+)["”]/g) ??
          []) {
          const path = officePath(match[1]);
          if (path && path !== result.path) inputs.add(path);
        }
      }
      if ("source" in spec) inputs.add(spec.source);
      const source = {
        turn,
        inputs: [...inputs].slice(0, 24),
        parent: "source" in spec ? spec.source : null,
      };
      await wr
        .setMetadata({
          ["folio.result." +
          encodeURIComponent(agent) +
          ":" +
          encodeURIComponent(result.path) +
          ":" +
          turn]: {
            agent,
            path: result.path,
            origin: "writes",
            source,
            receipt:{sha256:result.sha256,sourceSha256:result.sourceSha256??null,size:result.size},
            at: Date.now(),
          },
        })
        .catch(() => {});
      return result;
    },
  );
  return server.addHook("agent.open.before", async ({ request }, { paseo }) => {
    const id = request.workspaceId,
      name = "folio_office";
    if (
      !id ||
      request.background ||
      request.purpose !== "interactive" ||
      request.metadata["folio.office"] !== true ||
      !request.capabilities.tools ||
      request.capabilities.disabledTools.includes(name) ||
      request.tools.some((t) => t.name === name)
    )
      return;
    const w = await paseo.workspaces.ref(id).refresh();
    if (w?.workspaceDirectory !== request.cwd) return;
    const tool = defineAgentTool({
      name,
      title: "生成或另存办公文件",
      description:
        "Create an editable DOCX, XLSX or PPTX or change an exact text node or existing cell into a new file. Output new root filename only. Never overwrite." + (request.capabilities.appendSystemPrompt ? "" : "\n"+sessionGuide(request)),
      input: z.object({ spec: officeSpec }),
      async execute({ spec }, ctx) {
        const {agent,paseo,signal}=ctx;
        const current = await paseo.workspaces.ref(id).refresh();
        const a = await paseo.agents.ref(agent.id).refresh();
        if (
          signal.aborted ||
          agent.id !== request.agentId ||
          agent.workspaceId !== id ||
          agent.cwd !== request.cwd ||
          current?.workspaceDirectory !== agent.cwd ||
          a?.agent.metadata?.["folio.office"] !== true
        )
          return { isError: true, text: "任务未授权此能力" };
        return track(ctx,"write",spec.name,async()=>{
          try {
            const req=await currentRequest(ctx);
            if(req&&previous(req.text)?.saved.some(([,name])=>name===spec.name))throw Error("这个文件已完成，请直接读取并继续剩余工作。");
            const k=req?JSON.stringify([id,agent.id,req.turn,spec.name]):null;
            const prior=k?receipts.get(k):undefined;
            let result:Awaited<ReturnType<typeof writeOffice>>,replayed=false;
            if(prior){
              if(prior.spec!==JSON.stringify(spec))throw Error("同一名称已有不同方案，请另存新文件");
              const bytes=await readCurrent(agent.cwd,spec.name);
              if(createHash("sha256").update(bytes).digest("hex")!==prior.result.sha256)throw Error("已有文件内容已变化，请重新核对");
              result=prior.result;replayed=true;
            }else{
              result=await write(agent.cwd,spec);
              if(k){receipts.set(k,{spec:JSON.stringify(spec),result});if(receipts.size>128)receipts.delete(receipts.keys().next().value!)}
            }
            let collected=false;
            if(req){
              const source=requestSources(ctx,req,"source" in spec?spec.source:undefined);
              source.inputs=source.inputs.filter(p=>p!==result.path);
              try{
                await paseo.workspaces.ref(id).setMetadata({
                  ["folio.result."+encodeURIComponent(agent.id)+":"+encodeURIComponent(result.path)+":"+req.turn]:
                  {agent:agent.id,path:result.path,origin:"writes",source,receipt:{sha256:result.sha256,sourceSha256:result.sourceSha256??null,size:result.size},at:Date.now()}
                });
                collected=true;
              }catch{}
            }
            return {
              structuredContent:{replayed,collected},
              text:JSON.stringify({...result,replayed,collected})+"\n在回复中使用相对路径链接 [打开文件]("+result.path+")。"
            };
          }catch(e){
            if((e as NodeJS.ErrnoException)?.code==="EEXIST")return {isError:true,text:"目标文件已存在，未覆盖。请另存新文件名。",structuredContent:{conflict:true}};
            return {isError:true,text:e instanceof Error?e.message.slice(0,250):"Office 操作失败"};
          }
        });
      },
    });
    return { ...request, tools: [...request.tools, tool] };
  });
}
