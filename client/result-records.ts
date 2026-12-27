import {resultKey as key} from "./turns";
import {parseSource} from "./provenance";
import {officePath} from "./reply-files";
export type Origin = "writes" | "inputs" | "links";
export function records(meta: Readonly<Record<string, unknown>>) {
  return Object.entries(meta).flatMap(([k, v]) => {
    if (!k.startsWith("folio.result.") || !v || typeof v !== "object")
      return [];
    const source = parseSource(
      (v as Record<string, unknown>).source,
      String((v as Record<string, unknown>).path),
    );
    const { agent, path, origin, at } = v as Record<string, unknown>;
    if (
      typeof agent !== "string" ||
      !agent ||
      typeof path !== "string" ||
      officePath(path) !== path ||
      typeof at !== "number" ||
      (origin !== "writes" && origin !== "inputs" && origin !== "links") ||
      (key(agent, path) !== k && key(agent, path, source?.turn) !== k)
    )
      return [];
    return [
      {
        agent,
        path,
        origin: origin as Origin,
        at,
        source,
        field: k,
      },
    ];
  });
}
