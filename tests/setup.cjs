const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { join, delimiter } = require("node:path");
function load(entry) {
  const m = { exports: {} };
  const src = require("esbuild").buildSync({
    entryPoints: [entry],
    platform: "node",
    bundle: true,
    write: false,
    external: ["@getpaseo/plugin"],
  }).outputFiles[0].text;
  new Function("module", "require", src)(m, (id) =>
    id === "@getpaseo/plugin" ? { defineRpc: (x) => x } : require(id),
  );
  return m.exports;
}
const { models, state, available, first, finish } = load("client/readiness.ts");
const p = {
  status: "ready",
  enabled: true,
  models: [{ id: "a" }, { id: "a" }, { id: "b", isSelectable: false }],
};
assert.equal(models(p).length, 1);
assert.equal(available({ ...p, enabled: false }), false);
assert.equal(state({ ...p, status: "unavailable" }), "不可用");
assert.equal(state({ ...p, models: [] }), "待选模型");
assert.equal(state({ ...p, status: "error" }), "检测失败");
assert.equal(first("h"), true);
finish("h");
assert.equal(first("h"), false);
assert.equal(first("h2"), true);
global.localStorage = {
  getItem: (k) => (k === "folio.setup.v1.h2" ? "done" : null),
};
assert.equal(first("h2"), false);
const { installed } = load("server/runtime.ts");
(async () => {
  const dir = await fs.mkdtemp(
    join(require("node:os").tmpdir(), "folio-probe-"),
  );
  try {
    assert.deepEqual(await installed(dir), []);
    for (const name of ["omp", "opencode", "codex"])
      await fs.writeFile(
        join(dir, name + (process.platform === "win32" ? ".cmd" : "")),
        "exit 1",
        { mode: 0o700 },
      );
    assert.deepEqual(await installed(dir + delimiter + dir), [
      "codex",
      "opencode",
      "omp",
    ]);
    assert.deepEqual(await installed("."), []);
    if (process.platform !== "win32") {
      await fs.chmod(join(dir, "omp"), 0o600);
      assert.deepEqual(await installed(dir), ["codex", "opencode"]);
    }
    console.log("first use, providers, models and command discovery passed");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
})();
