import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  open,
  realpath,
  lstat,
  mkdir,
  readdir,
  rename,
  unlink,
} from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { officePath } from "../shared/reply-files";
import type { Item } from "../shared/archive";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const limit = 5 * 1024 * 1024;
export function archive(home: string) {
  const homePath = resolve(home);
  const jobs = new Map<string, Promise<unknown>>();
  return function access(
    workspace: string,
    dir: string,
    path: string,
    op: "list" | "save" | "auto" | "copy" | "pause" | "resume",
    source?: { turn: string; agent: string },
    version?: string,
  ) {
    const run = async () => {
      if (
        officePath(path) !== path ||
        !/[.](docx|pptx|xlsx|md|txt|csv|pdf)$/i.test(path)
      )
        throw Error("不支持此路径");
      const base = await realpath(dir);
      const creating = op === "save";
      // Resolve host path aliases (e.g. macOS /var) before checking archive directories.
      if (creating) await mkdir(homePath, { mode: 0o700, recursive: true });
      const canonicalHome = await realpath(homePath).catch((e) => {
        if (!creating && e.code === "ENOENT") return null;
        throw e;
      });
      if (!canonicalHome) return { rows: [] as Item[] };
      const root = join(canonicalHome, "folio-history-v1");
      const name = resolve(base, path);
      if (!name.startsWith(base + sep) || name.startsWith(root + sep))
        throw Error("工作区路径无效");
      const folder = join(
        root,
        digest(JSON.stringify([workspace, base, path])),
      );
      for (const d of [root, folder]) {
        if (creating) await mkdir(d, { mode: 0o700, recursive: true });
        const info = await lstat(d).catch((e) => {
          if (e.code !== "ENOENT") throw e;
          return null;
        });
        if (!info) return { rows: [] as Item[] };
        if (
          !info.isDirectory() ||
          info.isSymbolicLink() ||
          (await realpath(d)) !== d
        )
          throw Error("版本目录无效");
      }
      const flag = join(folder, "paused");
      if (op === "pause") {
        const handle = await open(
          flag,
          constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY,
          0o600,
        ).catch((e) => {
          if (e.code !== "EEXIST") throw e;
        });
        await handle?.close();
      }
      if (op === "resume")
        await unlink(flag).catch((e) => {
          if (e.code !== "ENOENT") throw e;
        });
      const files = await readdir(folder),
        paused = files.includes("paused");
      if (paused && op === "auto") return { rows: [] as Item[], paused };
      const ids = files
        .filter((s) => /^\d{13}-[a-f0-9-]{36}$/.test(s))
        .sort()
        .reverse();
      const data = async (id: string, header = false) => {
        const p = join(folder, id);
        const stat = await lstat(p);
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit + 4096)
          throw Error("版本文件无效");
        const file = await open(
          p,
          constants.O_RDONLY | (constants.O_NOFOLLOW || 0),
        );
        let b: Buffer;
        try {
          const checked = await file.stat();
          if (
            checked.dev !== stat.dev ||
            checked.ino !== stat.ino ||
            checked.size !== stat.size
          )
            throw Error("版本已变化");
          b = Buffer.alloc(header ? Math.min(4096, stat.size) : stat.size);
          if ((await file.read(b, 0, b.length, 0)).bytesRead !== b.length)
            throw Error("读取不完整");
        } finally {
          await file.close();
        }
        const end = b.indexOf(10);
        if (end < 0 || end > 4096) throw Error("版本记录无效");
        const row = JSON.parse(b.toString("utf8", 0, end)) as Item;
        if (row.id !== id || row.size !== stat.size - end - 1)
          throw Error("版本记录不完整");
        return { row, bytes: b.subarray(end + 1) };
      };
      if (op === "copy") {
        if (!version || !ids.includes(version)) throw Error("该版本已过期");
        return { rows: [] as Item[], bytes: (await data(version)).bytes };
      }
      const rows: Item[] = [];
      for (const id of ids.slice(0, 10)) rows.push((await data(id, true)).row);
      if (
        op === "pause" ||
        op === "resume" ||
        op === "list" ||
        (!creating && !rows.length)
      )
        return { rows, paused };
      const bytes = await readCurrent(dir, path);
      if (ids.length && (await data(ids[0])).bytes.equals(bytes))
        return { rows, paused };
      const time = Math.max(Date.now(), (rows[0]?.time ?? 0) + 1);
      const id = time + "-" + randomUUID();
      const row = { id, time, size: bytes.length, ...source };
      const dest = join(folder, id),
        tmp = dest + ".tmp";
      const out = await open(tmp, "wx", 0o600);
      try {
        await out.writeFile(
          Buffer.concat([Buffer.from(JSON.stringify(row) + "\n"), bytes]),
        );
        await out.sync();
      } finally {
        await out.close();
      }
      await rename(tmp, dest);
      for (const old of ids.slice(9)) await unlink(join(folder, old));
      return { rows: [row, ...rows].slice(0, 10), paused };
    };
    const k = JSON.stringify([workspace, path]);
    const result = (jobs.get(k) ?? Promise.resolve()).then(run, run);
    jobs.set(k, result);
    const clear = () => {
      if (jobs.get(k) === result) jobs.delete(k);
    };
    result.then(clear, clear);
    return result;
  };
}

async function check(dir: string, path: string) {
  if (!path || officePath(path) !== path) throw Error("路径无效");
  const base = await realpath(dir),
    name = resolve(base, path);
  if (!name.startsWith(base + sep)) throw Error("路径无效");
  if ((await realpath(name)) !== name) throw Error("不能备份符号链接");
  const st = await lstat(name);
  if (!st.isFile() || st.nlink !== 1) throw Error("仅支持 5 MiB 内的普通文件");

  return { name, st };
}
export async function inspect(dir: string, path: string, withStamp=false) {
  try {
    const { st } = await check(dir, path);
    return {
      status: st.size > limit ? ("large" as const) : ("ready" as const),
      size: st.size,
      ...(withStamp?{stamp: st.ctimeMs+":"+st.mtimeMs+":"+st.size}:{}),
    };
  } catch (e) {
    return {
      status:
        (e as NodeJS.ErrnoException).code === "ENOENT"
          ? ("missing" as const)
          : ("blocked" as const),
      size: 0,
    };
  }
}
export async function readCurrent(dir: string, path: string) {
  const { name, st } = await check(dir, path);
  if (st.size > limit) throw Error("超过下载限制");
  const f = await open(name, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  let bytes: Buffer;
  try {
    const s = await f.stat();
    if (
      s.dev !== st.dev ||
      s.ino !== st.ino ||
      s.size !== st.size ||
      (await realpath(name)) !== name
    )
      throw Error("文件已变化");
    bytes = Buffer.alloc(s.size);
    const n = await f.read(bytes, 0, s.size, 0);
    const end = await f.stat();
    if (
      n.bytesRead !== s.size ||
      end.size !== s.size ||
      end.ctimeMs !== s.ctimeMs
    )
      throw Error("请等待文件写入完成");
  } finally {
    await f.close();
  }
  return bytes;
}
