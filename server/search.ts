import {ignore} from "./catalog";
import { Worker } from "node:worker_threads";
import { opendir, realpath } from "node:fs/promises";
import { join } from "node:path";
import { extractor } from "./extractor";
import { readCurrent } from "./archive";
import { officePath } from "../shared/reply-files";
import type { Result, Hit } from "../shared/search";
type Fragment = Omit<Hit, "path">;
export interface SearchProvider {
  search(root: string, query: string, signal?: AbortSignal): Promise<Result>;
}
let active = 0;
export async function search(
  root: string,
  term: string,
  signal?: AbortSignal,
): Promise<Result> {
  const query = term.trim().replace(/\s+/g, " ").toLowerCase();
  if (!query || query.length > 100 || active >= 2)
    throw Error("查询无效或正忙");
  const result: Result = { hits: [], checked: 0, skipped: 0, partial: false };
  const base = await realpath(root);
  if (active >= 2) throw Error("请稍后重试");
  active++;
  const queue = [""],
    start = Date.now();
  let worker: Worker | undefined,
    entries = 0,
    bytes = 0;
  try {
    outer: while (queue.length) {
      const dir = queue.shift()!;
      const parent = join(base, dir);
      if ((await realpath(parent).catch(() => null)) !== parent) {
        result.skipped++;
        continue;
      }
      const stream = await opendir(parent).catch(() => null);
      if (!stream) {
        result.skipped++;
        continue;
      }
      for await (const entry of stream) {
        if (signal?.aborted) throw Error("取消搜索");
        if (
          ++entries > 4000 ||
          result.checked >= 150 ||
          Date.now() - start > 10000 ||
          result.hits.length >= 30 ||
          bytes >= 32 * 1024 * 1024
        ) {
          result.partial = true;
          break outer;
        }
        const name = entry.name;
        if (
          name.startsWith(".") ||
          name.startsWith("~$") ||
          entry.isSymbolicLink()
        )
          continue;
        const path = dir ? dir + "/" + name : name;
        if (entry.isDirectory()) {
          if (!ignore.has(name) && !/[\\:%?#]/.test(name)) queue.push(path);
          continue;
        }
        if (!entry.isFile() || officePath(path) !== path) continue;
        result.checked++;
        const ext = name.split(".").pop()!.toLowerCase();
        const byName = name.toLowerCase().includes(query);
        let fragment: Fragment | null = null;
        try {
          if (!["png", "jpg", "jpeg"].includes(ext)) {
            const data = await readCurrent(base, path);
            bytes += data.length;
            worker ??= new Worker(extractor, {
              eval: true,
              resourceLimits: { maxOldGenerationSizeMb: 150 },
            });
            const w = worker;
            const value = await new Promise<{
              body: Fragment | null;
              partial: boolean;
            }>((resolve, reject) => {
              const stop = () => {
                clearTimeout(timer);
                w.off("message", done);
                w.off("error", bad);
                w.off("exit", bad);
              };
              function done(v: { body: Fragment | null; partial: boolean }) {
                stop();
                resolve(v);
              }
              function bad() {
                stop();
                reject(Error("无法解析"));
              }
              const timer = setTimeout(bad, 3500);
              w.once("error", bad);
              w.once("exit", bad);
              w.once("message", done);
              w.postMessage({ bytes: data, ext, query });
            });
            fragment = value.body;
            if (value.partial) result.skipped++;
          }
        } catch {
          result.skipped++;
          if (worker) {
            worker.on("error", () => {});
            void worker.terminate();
            worker = undefined;
          }
        }
        if (byName || fragment)
          result.hits.push({
            path,
            ...(fragment ?? { location: "文件名", excerpt: name }),
          });
      }
    }
    return result;
  } finally {
    active--;
    if (worker) void worker.terminate();
  }
}
