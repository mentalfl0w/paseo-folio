import { build } from "esbuild";
import { writeFileSync } from "node:fs";
const out = await build({
  entryPoints: ["office/search.mjs"],
  platform: "node",
  format: "cjs",
  bundle: true,
  write: false,
  minify: true,
  define: { "import.meta.url": JSON.stringify("file:///folio-worker.cjs") },
});
writeFileSync(
  "server/extractor.ts",
  "export const extractor=" + JSON.stringify(out.outputFiles[0].text) + ";\n",
);
