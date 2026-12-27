import {tr} from "./lang";
import {
  localVersions,
  same,
  difference,
  compare,
  type Snapshot,
  type VersionStore,
} from "./versions";
import Zip from "./zip";
import type { PluginFile } from "@getpaseo/plugin/client";
const pending = new Map<string, Promise<unknown>>();
export const max = 5 * 1024 * 1024;
export function checkpoint(
  key: string,
  file: PluginFile,
  start = false,
  store: VersionStore = localVersions,
) {
  const run = async () => {
    const rows = await store.read(key);
    if (!start && !rows.length) return rows;
    if (file.size > max) throw Error(tr("文件超过 5 MiB，已暂停记录。","Tracking paused above 5 MiB."));
    const bytes = await file.readBytes();
    if (bytes.length > max) throw Error(tr("文件超过 5 MiB，已暂停记录。","Tracking paused above 5 MiB."));
    const last = rows[0];
    if (!last || last.pending || !same(last.after, bytes)) {
      const s: Snapshot = {
        before: last?.after ?? bytes,
        after: bytes,
        time: Date.now(),
        old: "",
        next: "",
      };
      if (last?.pending) s.before = last.before;
      await store.stage(key, s);
      await store.confirm(key, s);
    }
    const saved = await store.read(key);
    if (
      !saved[0] ||
      !same(saved[0].after, bytes) ||
      !same(await file.readBytes(), bytes)
    )
      throw Error(tr("文件正在变化，请刷新后重试。","File changing. Refresh and retry."));
    return saved;
  };
  const job = (pending.get(key) ?? Promise.resolve()).then(run, run);
  pending.set(key, job);
  const clear = () => {
    if (pending.get(key) === job) pending.delete(key);
  };
  job.then(clear, clear);
  return job;
}
async function text(bytes: Uint8Array, ext: string) {
  if (["md", "txt", "csv"].includes(ext))
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const zip = await Zip.loadAsync(bytes);
  const names = Object.keys(zip.files)
    .filter((n) =>
      ext === "pptx"
        ? /^ppt\/slides\/slide\d+\.xml$/.test(n)
        : /^xl\/worksheets\/sheet\d+\.xml$/.test(n),
    )
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (!names.length || names.length > 200) throw Error();
  let budget = 5000000;
  async function read(n: string) {
    const xml = await zip.file(n)?.async("string");
    if (!xml || (budget -= xml.length) < 0 || /<!DOCTYPE/i.test(xml))
      throw Error();
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.querySelector("parsererror")) throw Error();
    return doc;
  }
  const strings = zip.files["xl/sharedStrings.xml"]
    ? Array.from(
        (await read("xl/sharedStrings.xml")).getElementsByTagNameNS("*", "si"),
        (s) => s.textContent,
      )
    : [];
  const lines: string[] = [];
  for (const name of names) {
    const doc = await read(name);
    const id = name.match(/(\d+)\.xml$/)![1];
    if (ext === "pptx")
      lines.push(
        tr("幻灯片 ","Slide ") +
          id +
          "　" +
          Array.from(
            doc.getElementsByTagNameNS("*", "t"),
            (n) => n.textContent,
          ).join(" "),
      );
    else
      for (const c of Array.from(doc.getElementsByTagNameNS("*", "c"))) {
        const v = c.getElementsByTagNameNS("*", "v")[0]?.textContent ?? "";
        const formula = c.getElementsByTagNameNS("*", "f")[0]?.textContent;
        const value = formula
          ? "=" + formula
          : c.getAttribute("t") === "s"
            ? strings[Number(v)]
            : c.textContent;
        lines.push(tr("工作表 ","Sheet ") + id + " · " + c.getAttribute("r") + "　" + value);
        if (lines.length > 30000) throw Error();
      }
  }
  return lines.join("\n");
}
export async function changes(a: Uint8Array, b: Uint8Array, ext: string) {
  if (same(a, b)) return { old: "", next: "" };
  if (ext === "docx") return compare(a, b);
  const left = await text(a, ext),
    right = await text(b, ext);
  if (left === right) return { old: "", next: "" };
  if (left.length + right.length > 1000000) throw Error();
  return difference(left, right);
}
