type Entry = {
  seqStart: number;
  item: { type: string; text?: string };
};

export function replyDocumentPaths(
  entries: readonly Entry[],
  resolve = documentPath,
): string[] {
  const paths = new Set<string>();
  const recent = [...entries].sort((a, b) => b.seqStart - a.seqStart);
  for (const { item } of recent) {
    if (item.type === "user_message" || item.type === "provider_switch") break;
    if (item.type !== "assistant_message" || !item.text) continue;
    const text = item.text.replace(
      /^\s*(```+|~~~+)[^\n]*\n[\s\S]*?(?:^\s*\1[^\n]*$|(?![\s\S]))/gm,
      "",
    );
    for (const match of text.matchAll(
      /(?<!!)\[[^\]\n]+\]\(\s*(?:<([^<>\n]+)>|([^\s()<>]+))\s*\)/g,
    )) {
      const path = resolve(match[1] ?? match[2]);
      if (!path) continue;
      paths.add(path);
      if (paths.size === 12) return [...paths];
    }
  }
  return [...paths];
}

export function documentPath(target: string): string | null {
  const path = officePath(target);
  return path && /\.docx$/i.test(path) ? path : null;
}
export function officePath(target: string): string | null {
  if (!target || target.length > 1024 || /[?#]/.test(target)) return null;
  let path: string;
  try {
    path = decodeURIComponent(target).replace(/^\.\//, "");
  } catch {
    return null;
  }
  if (
    !/\.(docx|xlsx|pptx|wps|et|ofd|dps|doc|xls|ppt|csv|pdf|txt|md|png|jpe?g)$/i.test(path) ||
    /[\\:?#%\x00-\x1f\x7f]/.test(path)
  )
    return null;
  if (
    path
      .split("/")
      .some((part) => !part || /^\./.test(part) || /[. ]$/.test(part))
  )
    return null;
  return path;
}

export type EditProposal = { path: string; before: string; after: string };

export function replyEditProposals(entries: readonly Entry[]): EditProposal[] {
  const proposals = new Map<string, EditProposal>();
  for (const { item } of [...entries].sort((a, b) => b.seqStart - a.seqStart)) {
    if (item.type === "user_message" || item.type === "provider_switch") break;
    if (item.type !== "assistant_message" || !item.text) continue;
    for (const match of item.text.matchAll(
      /^[ \t]*```([^`\r\n]*)\r?\n([\s\S]*?)(?:^[ \t]*```[ \t]*\r?$|(?![\s\S]))/gm,
    )) {
      if (
        match[1].trim() !== "folio-edit" ||
        match[2].length > 24000 ||
        !/[\r\n][ \t]*```[ \t]*\r?$/.test(match[0])
      )
        continue;
      try {
        const { path: raw, before, after } = JSON.parse(match[2]);
        const path = typeof raw === "string" ? documentPath(raw) : null;
        if (
          !path ||
          typeof before !== "string" ||
          typeof after !== "string" ||
          !before.trim() ||
          !after.trim() ||
          before === after ||
          before.length > 4000 ||
          after.length > 4000 ||
          /[\x00-\x1f]/.test(before + after)
        )
          continue;
        const proposal = { path, before, after };
        proposals.set(JSON.stringify(proposal), proposal);
        if (proposals.size >= 12) return [...proposals.values()];
      } catch {
        continue;
      }
    }
  }
  return [...proposals.values()];
}
