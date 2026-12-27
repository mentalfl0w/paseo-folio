import { officePath } from "./reply-files";
export type Source = { inputs: string[]; parent: string | null; turn: number };
export function provenance(
  text: string,
  inputs: string[],
  turn: number,
): Source {
  const match = text.match(
    /^请继续修改工作区文件 "([^"\n]+)"，(?:保留原件|保留该副本)并另存为新文件。修改要求：/u,
  );
  return {
    inputs: inputs.slice(0, 24),
    parent: match && inputs.includes(match[1]) ? match[1] : null,
    turn,
  };
}
export function parseSource(value: unknown, target: string): Source | null {
  if (!value || typeof value !== "object") return null;
  const s = value as Source;
  if (
    !Number.isSafeInteger(s.turn) ||
    s.turn < 0 ||
    !Array.isArray(s.inputs) ||
    s.inputs.length > 24
  )
    return null;
  const inputs = [
    ...new Set(
      s.inputs.filter(
        (p) => typeof p === "string" && p !== target && officePath(p) === p,
      ),
    ),
  ];
  return {
    inputs,
    parent: s.parent && inputs.includes(s.parent) ? s.parent : null,
    turn: s.turn,
  };
}
