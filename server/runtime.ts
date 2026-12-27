import { access, stat } from "node:fs/promises";
import { constants } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";
import { tools } from "../shared/setup";
export async function installed(search = process.env.PATH ?? "") {
  const dirs = [...new Set(search.split(delimiter).filter(isAbsolute))].slice(
    0,
    128,
  );
  const ext =
    process.platform === "win32" ? [".exe", ".cmd", ".bat", ".com"] : [""];
  const hits = await Promise.all(
    tools.map(async (name) => {
      for (const dir of dirs)
        for (const suffix of ext) {
          const file = join(dir, name + suffix);
          try {
            if (!(await stat(file)).isFile()) continue;
            await access(file, constants.X_OK);
            return true;
          } catch {}
        }
      return false;
    }),
  );
  return tools.filter((_, i) => hits[i]);
}
