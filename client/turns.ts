import {tr} from "./lang";
import { officeRequestText } from "../shared/office-instruction";
import { outputs } from "./outputs";
import { provenance, type Source } from "./provenance";
import { officePath, replyDocumentPaths } from "./reply-files";
type Entry = {
  seqStart: number;
  item: {
    type: string;
    text?: string;
    status?: unknown;
    detail?: unknown;
    error?: unknown;
  };
};
export function turns(entries: readonly Entry[], cwd: string, local: boolean) {
  const result = [];
  const later = new Set<string>();
  let batch: Entry[] = [];
  for (const e of entries) {
    if (e.item.type === "provider_switch") break;
    if (e.item.type !== "user_message") {
      batch.push(e);
      continue;
    }
    const text = officeRequestText(e.item.text ?? "");
    const inputs = new Set<string>();
    for (const m of text.matchAll(/["“]([^"”\n]+)["”]/g)) {
      const path = officePath(m[1]);
      if (path) inputs.add(path);
    }
    const writes = local ? outputs(batch, cwd) : [];
    const source = provenance(text, [...inputs], e.seqStart);
    result.push({
      source,
      title:
        text
          .replace(
            /^请继续修改工作区文件 "[^"\n]+"，保留原件并另存为新文件。修改要求：/u,
            "",
          )
          .replace(/^Continue editing workspace file "[^"\n]+"\. Keep the original and save a new copy\. Changes:/u,"")
          .trim() || tr("附件请求","Attachment request"),
      writes,
      inputs: [...inputs],
      links: replyDocumentPaths(batch, officePath).filter(
        (p) => !writes.includes(p) && !inputs.has(p),
      ),
      updated: writes.filter((p) => later.has(p)),
    });
    writes.forEach((p) => later.add(p));
    batch = [];
  }
  return result;
}
export function resultKey(agent: string, path: string, turn?: number) {
  return (
    "folio.result." +
    encodeURIComponent(agent) +
    ":" +
    encodeURIComponent(path) +
    (turn === undefined ? "" : ":" + turn)
  );
}

// MCP output receipts are persisted in workspace result metadata, whereas
// a provider's projected event may expose only a generic MCP call. Attribute
// the collected write to its exact agent and turn, not the assistant's link.
export function withRecordedWrites(
  history: ReturnType<typeof turns>,
  records: readonly {agent:string; path:string; origin:string; source:Source|null}[],
  agent: string,
) {
  const later = new Set<string>();
  return history.map(row => {
    const receipts=records.filter(r=>r.agent===agent && r.origin==="writes" &&
      r.source?.turn===row.source.turn && officePath(r.path)===r.path);
    const recorded=receipts.map(r=>r.path);
    const writes=[...new Set([...row.writes,...recorded])];
    const inputs=[...new Set([...row.inputs,...receipts.flatMap(r=>r.source?.inputs??[])])].slice(0,24);
    const source={...row.source,inputs};
    const updated=writes.filter(p=>later.has(p));
    writes.forEach(p=>later.add(p));
    return {...row,source,writes,inputs,updated,links:row.links.filter(p=>!writes.includes(p))};
  });
}
