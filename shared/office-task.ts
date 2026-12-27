import { z } from "zod";
import { defineRpc } from "@getpaseo/plugin";
import { officePath } from "./reply-files";
const text = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine(
      (s) => !/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(s),
      "Invalid XML text",
    );
const name = z
  .string()
  .min(6)
  .max(120)
  .refine(
    (p) =>
      officePath(p) === p && !p.includes("/") && /\.(docx|xlsx|pptx)$/.test(p),
    "Output must be a new Office filename in the workspace root",
  );
const source = z
  .string()
  .max(1024)
  .refine((p) => officePath(p) === p && /\.(docx|xlsx|pptx)$/.test(p));
const cell = z.union([
  z
    .string()
    .max(1024)
    .refine((s) => !/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(s)),
  z.number().finite(),
  z.boolean(),
  z.null(),
  z
    .object({
      formula: z
        .string()
        .max(150)
        .refine(
          (s) =>
            /^[=A-Z0-9+*/().,:$% -]+$/i.test(s) &&
            !/[A-Z]{1,}\s*\(/i.test(
              s.replace(/\b(SUM|AVERAGE|COUNT|MIN|MAX|ROUND)\s*\(/gi, "("),
            ),
          "Only local arithmetic and basic aggregate formulas",
        ),
    })
    .strict(),
]);
const block = z
  .object({ kind: z.enum(["heading", "paragraph"]), text: text(1600) })
  .strict();
const doc = z
  .object({
    kind: z.literal("docx"),
    name,
    title: text(100),
    blocks: z.array(block).min(1).max(50),
  })
  .strict();
const sheet = z
  .object({
    name: text(31),
    rows: z.array(z.array(cell).min(1).max(30)).min(1).max(500),
  })
  .strict();
const book = z
  .object({
    kind: z.literal("xlsx"),
    name,
    sheets: z.array(sheet).min(1).max(8),
  })
  .strict();
const slides = z
  .object({ title: text(60), bullets: z.array(text(80)).min(1).max(5) })
  .strict();
const ppt = z
  .object({
    kind: z.literal("pptx"),
    name,
    slides: z.array(slides).min(1).max(8),
  })
  .strict();
const editText = z
  .object({
    kind: z.literal("replace"),
    name,
    source,
    before: text(1500),
    after: text(1500),
    slide: z.number().int().min(1).max(100).optional(),
  })
  .strict();
const editCell = z
  .object({
    kind: z.literal("cell"),
    name,
    source,
    sheet: text(31),
    cell: z.string().regex(/^[A-Z]{1,3}[1-9][0-9]{0,6}$/),
    before: z.string().max(1024),
    value: cell,
  })
  .strict();
export const officeSpec = z
  .discriminatedUnion("kind", [doc, book, ppt, editText, editCell])
  .superRefine((v, ctx) => {
    const ext = v.name.split(".").pop();
    if (
      (["docx", "xlsx", "pptx"].includes(v.kind) && ext !== v.kind) ||
      (v.kind === "replace" &&
        (!(ext === "docx" || ext === "pptx") ||
          !v.source.endsWith("." + ext) ||
          v.source === v.name ||
          (ext === "pptx" && !v.slide) ||
          (ext === "docx" && v.slide !== undefined))) ||
      (v.kind === "cell" &&
        (ext !== "xlsx" || !v.source.endsWith(".xlsx") || v.source === v.name))
    )
      ctx.addIssue({
        code: "custom",
        message: "Output type or revision path mismatch",
      });
    if (
      v.kind === "xlsx" &&
      v.sheets.reduce(
        (n, s) => n + s.rows.reduce((m, r) => m + r.length, 0),
        0,
      ) > 3000
    )
      ctx.addIssue({ code: "custom", message: "Maximum 3000 cells" });
    if (JSON.stringify(v).length > 90000)
      ctx.addIssue({
        code: "custom",
        message: "Office specification too large",
      });
  });
export type OfficeSpec = z.infer<typeof officeSpec>;
export const officeRpc = defineRpc({
  name: "folio.office.write",
  input: z.object({
    workspace: z.string().min(1).max(256),
    agent: z.string().min(1).max(256),
    turn: z.number().int().nonnegative(),
    spec: officeSpec,
  }),
  output: z.object({ path: z.string(), size: z.number() }),
});
export { officeInstruction, officeRequestText } from "./office-instruction";
type Entry = { item: { type: string; text?: string } };
export function officeProposals(entries: readonly Entry[]) {
  const out: OfficeSpec[] = [];
  const names = new Set<string>();
  for (const { item } of entries) {
    if (item.type === "user_message" || item.type === "provider_switch") break;
    if (
      item.type !== "assistant_message" ||
      !item.text ||
      item.text.length > 200000
    )
      continue;
    for (const m of item.text.matchAll(
      /^~~~folio-office\s*\r?\n([\s\S]*?)\r?\n~~~\s*$|^```folio-office\s*\r?\n([\s\S]*?)\r?\n```\s*$/gm,
    )) {
      try {
        const r = officeSpec.safeParse(JSON.parse(m[1] ?? m[2]));
        if (r.success && !names.has(r.data.name)) {
          out.push(r.data);
          names.add(r.data.name);
          if (out.length >= 6) return out;
        }
      } catch {}
    }
  }
  return out;
}
