import { build } from "esbuild";
import { writeFileSync } from "node:fs";
const {
  outputFiles: [out],
} = await build({
  entryPoints: ["frame.mjs"],
  bundle: true,
  minify: true,
  write: false,
  legalComments: "inline",
});
writeFileSync(
  "client/renderer.ts",
  "export const renderer=" +
    JSON.stringify(out.text.replace(/<\/script/gi, "<\\/script")),
);
await build({stdin:{contents:'export {default} from "jszip"',resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',minify:true,outfile:'client/zip.js'})
