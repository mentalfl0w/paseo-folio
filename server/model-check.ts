import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
type PaseoApi = PluginHandlerContext["paseo"];
import { mkdtemp, rmdir, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import {
  checkStartRpc,
  checkStateRpc,
  checkPrompt,
  classify,
  type CheckResult,
} from "../shared/model-check";
export async function verifyModel(paseo:PaseoApi,check:CheckResult){
  return runIsolated(paseo,check);
}

export async function runIsolated(
  paseo: PaseoApi,
  check: CheckResult,
  task?:{prompt:string;receive:(text:string)=>void},
): Promise<CheckResult> {
  const start = Date.now(),
    agentId = randomUUID();
  let dir: string | undefined,
    agent: Awaited<ReturnType<PaseoApi["agents"]["create"]>> | undefined;
  let output: CheckResult = { ...check, status: "failed", reason: "other" };
  let cleanup: "done" | "incomplete" = "done";
  try {
    const catalog = await paseo.providers.waitForReady({ timeoutMs: 12000 });
    const p = catalog.entries.find((p) => p.provider === check.choice.provider);
    if (!p || p.enabled === false || p.status !== "ready") {
      output.reason = p?.error ? classify(p.error) : "missing";
      return output;
    }
    if (
      !p.models?.some(
        (m) => m.id === check.choice.model && m.isSelectable !== false,
      )
    ) {
      output.reason = "model";
      return output;
    }
    dir = await realpath(await mkdtemp(join(tmpdir(), "folio-model-check-")));
    agent = await paseo.agents.create({
      agentId,
      cwd: dir,
      background: true,
      title: task?"Folio 单处重写":"Folio 模型连通性测试",
      config: {
        provider: check.choice.provider + "/" + check.choice.model,
        toolPolicy: { preapproved: [], unmatched: "deny" },
        mcpServers: {},
      },
      prompt: task?.prompt??checkPrompt,
    });
    const response = await agent.waitForFinish(45000);
    if (response.status === "idle" && response.lastMessage?.trim()) {
      task?.receive(response.lastMessage.trim());
      output = {
        ...check,
        status:
          task || response.lastMessage.trim() === "FOLIO_OK" ? "ok" : "unexpected",
      };
    } else
      output.reason =
        response.status === "permission"
          ? "permission"
          : response.status === "timeout"
            ? "timeout"
            : classify(response.error ?? response.final?.lastError);
  } catch (error) {
    output.reason = classify(error);
  } finally {
    if (dir) {
      try {
        if (!agent) {
          const ref = paseo.agents.ref(agentId);
          const snap = await ref.refresh();
          if (snap?.agent.cwd === dir && snap.agent.background) agent = ref;
        }
        if (agent) {
          const workspaceId =
            agent.workspaceId || (await agent.refresh())?.agent.workspaceId;
          await agent.archive();
          // Archive only the newly-created empty, background test workspace.
          if (workspaceId) {
            const w = await paseo.workspaces.ref(workspaceId).refresh();
            if (w?.workspaceDirectory === dir && w.background) {
              const archived = await paseo.workspaces.archive(workspaceId);
              if (!archived.archivedAt) cleanup = "incomplete";
            }
          }
        }
        // Do not recursively delete arbitrary provider-created files.
        await rmdir(dir);
      } catch {
        cleanup = "incomplete";
      }
    }
    output.ms = Date.now() - start;
    output.finishedAt = Date.now();
    output.cleanup = cleanup;
  }
  return output;
}
export function registerModelCheck(server: PluginServerContext) {
  let running: CheckResult | null = null;
  const recent = new Map<string, CheckResult>();
  const key = (c: CheckResult["choice"]) =>
    JSON.stringify([c.provider, c.model]);
  const save = (r: CheckResult) => {
    const k = key(r.choice);
    recent.delete(k);
    recent.set(k, r);
    while (recent.size > 32) recent.delete(recent.keys().next().value!);
  };
  server.handle(checkStateRpc, async (choice) => ({
    result: recent.get(key(choice)) ?? null,
    busy: !!running,
  }));
  server.handle(checkStartRpc, async (choice, { paseo }) => {
    if (running) return running;
    const initial: CheckResult = {
      id: randomUUID(),
      choice,
      status: "running",
    };
    running = initial;
    save(initial);
    void verifyModel(paseo, initial)
      .then(save)
      .catch(() => {
        save({
          ...initial,
          status: "failed",
          reason: "other",
          finishedAt: Date.now(),
          cleanup: "incomplete",
        });
      })
      .finally(() => {
        running = null;
      });
    return initial;
  });
}
