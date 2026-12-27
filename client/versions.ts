import {tr} from "./lang";
import Zip from "./zip";
import type { PluginFilePanelProps } from "@getpaseo/plugin/client";
type FileHandle = PluginFilePanelProps["file"];
export type Snapshot = {
  pending?: boolean;
  before: Uint8Array;
  after: Uint8Array;
  old: string;
  next: string;
  time: number;
};
export function same(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
export async function replace(bytes: Uint8Array, old: string, next: string) {
  if (!old || !next.trim() || old === next || /[\x00-\x1f]/.test(old + next))
    throw Error(tr("请提供不同的单段文本，不含制表符或换行。","Enter a different paragraph without tabs or line breaks."));
  const zip = await Zip.loadAsync(bytes);
  if (Object.keys(zip.files).some((k) => /_xmlsignatures|vbaProject/i.test(k)))
    throw Error(tr("不支持修改签名文档或宏文档。","Signed and macro-enabled documents cannot be edited."));
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml || /<!DOCTYPE/i.test(xml)) throw Error(tr("无法识别文档。","Unknown document."));
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const nodes = [...doc.getElementsByTagNameNS(ns, "t")];
  const hits = nodes.filter((n) => n.textContent?.includes(old));
  const full = nodes.map((n) => n.textContent).join("");
  if (
    doc.querySelector("parsererror") ||
    hits.length !== 1 ||
    full.indexOf(old) !== full.lastIndexOf(old)
  )
    throw Error(tr("无法唯一定位。请重新选择一段格式一致、不重复的正文。","Select a unique paragraph with consistent formatting."));
  const node = hits[0];
  for (let el: Element | null = node; el; el = el.parentElement)
    if (
      ["del", "ins", "moveFrom", "moveTo", "fldSimple", "sdt"].includes(
        el.localName,
      )
    )
      throw Error(tr("不支持直接修改修订、域或内容控件。","Tracked edits, fields and content controls cannot be edited directly."));
  node.textContent = node.textContent!.replace(old, () => next);
  node.setAttributeNS(
    "http://www.w3.org/XML/1998/namespace",
    "xml:space",
    "preserve",
  );
  zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
  const out = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
  });
  if (out.length > 5242880) throw Error(tr("生成文件超过 5 MiB，未保存。","File exceeds 5 MiB. Not saved."));
  return out;
}
export interface VersionStore {
  read(key: string): Promise<Snapshot[]>;
  stage(key: string, value: Snapshot): Promise<void>;
  confirm(key: string, value: Snapshot): Promise<void>;
}
function transaction(
  key: string,
  mode: "read" | "stage" | "confirm",
  value?: Snapshot,
) {
  return new Promise<Snapshot[]>((resolve, reject) => {
    const db = indexedDB.open("paseo-folio-review-v1", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("previous");
    const error = () => reject(Error(tr("本地版本库不可用，请核对文件。","Local history unavailable. Check file.")));
    db.onerror = error;
    db.onsuccess = () => {
      const conn = db.result;
      const tx = conn.transaction(
        "previous",
        mode === "read" ? "readonly" : "readwrite",
      );
      const table = tx.objectStore("previous");
      const pending = "pending:" + key;
      const read = table.get(key),
        saved = table.get(pending);
      let rows: Snapshot[] = [];
      saved.onsuccess = () => {
        rows = Array.isArray(read.result)
          ? read.result
          : read.result
            ? [read.result]
            : [];
        if (mode === "read") {
          if (saved.result) rows.unshift({ ...saved.result, pending: true });
        } else if (mode === "stage") {
          if (saved.result && !same(saved.result.before, value!.before)) {
            const previous = {
              ...saved.result,
              pending: !same(saved.result.after, value!.before),
            };
            table.put([previous, ...rows].slice(0, 10), key);
          }
          table.put(value, pending);
        } else {
          if (
            !saved.result ||
            !same(saved.result.after, value!.after) ||
            !same(saved.result.before, value!.before)
          ) {
            tx.abort();
            return;
          }
          table.put([value, ...rows].slice(0, 10), key);
          table.delete(pending);
        }
      };
      tx.oncomplete = () => {
        conn.close();
        resolve(rows);
      };
      tx.onabort = () => {
        conn.close();
        error();
      };
    };
  });
}
export const localVersions: VersionStore = {
  read: (key) => transaction(key, "read"),
  stage: async (k, v) => {
    await transaction(k, "stage", v);
  },
  confirm: async (k, v) => {
    await transaction(k, "confirm", v);
  },
};
export function difference(a: string, b: string) {
  const left = Array.from(a),
    right = Array.from(b);
  let from = 0,
    end = 0;
  while (
    from < Math.min(left.length, right.length) &&
    left[from] === right[from]
  )
    from++;
  while (
    end < Math.min(left.length, right.length) - from &&
    left[left.length - end - 1] === right[right.length - end - 1]
  )
    end++;
  const excerpt = (chars: string[]) =>
    chars
      .slice(
        Math.max(0, from - 30),
        Math.min(chars.length, chars.length - end + 30),
      )
      .join("");
  return { old: excerpt(left), next: excerpt(right) };
}
async function body(bytes: Uint8Array) {
  const zip = await Zip.loadAsync(bytes);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml || /<!DOCTYPE/i.test(xml)) throw Error(tr("无法读取正文。","Cannot read text."));
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw Error(tr("正文解析失败。","Text parsing failed."));
  const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  return Array.from(doc.getElementsByTagNameNS(ns, "p"), (p) =>
    Array.from(p.getElementsByTagNameNS(ns, "t"), (t) => t.textContent).join(
      "",
    ),
  ).join("\n");
}
export async function compare(
  before: Uint8Array,
  after: Uint8Array,
): Promise<Snapshot> {
  return {
    before,
    after,
    ...difference(await body(before), await body(after)),
    time: Date.now(),
  };
}
const locks = new Set<string>();
export async function commit(
  key: string,
  file: FileHandle,
  s: Snapshot,
  store = localVersions,
) {
  if (locks.has(key)) throw Error(tr("正在保存，请稍后再试。","Saving. Try again later."));
  locks.add(key);
  try {
    const check = async () => {
      if (!same(await file.readBytes(), s.before))
        throw Error(tr("文件已变化，请重新核对。","File changed. Check again."));
    };
    await check();
    await store.stage(key, s);
    await check();
    await file.writeBytes(s.after);
    if (!same(await file.readBytes(), s.after))
      throw Error(tr("写入后文件已变化，请核对文件。","File changed after writing. Check again."));
    await store.confirm(key, s);
  } finally {
    locks.delete(key);
  }
}
