import { officePath } from "./reply-files";
type Event = {
  item: { type: string; status?: unknown; detail?: unknown; error?: unknown };
};
/** Newest first. A successful tool event is not proof the file still exists. */
export function outputs(events: readonly Event[], cwd: string) {
  const found = new Set<string>();
  const root = cwd.replaceAll("\\", "/").replace(/\/+$/, "") + "/";
  for (const { item } of events) {
    if (item.type === "provider_switch" || item.type === "user_message") break;
    if (
      item.type !== "tool_call" ||
      item.status !== "completed" ||
      item.error != null
    )
      continue;
    const d = item.detail as { type?: unknown; filePath?: unknown } | null;
    if (
      !d ||
      !["write", "edit"].includes(String(d.type)) ||
      typeof d.filePath !== "string"
    )
      continue;
    const file = d.filePath.replaceAll("\\", "/");
    const relative =
      cwd && file.startsWith(root) ? file.slice(root.length) : file;
    const path = officePath(relative);
    if (path && path === relative.replace(/^\.\//, "")) found.add(path);
  }
  return [...found];
}
