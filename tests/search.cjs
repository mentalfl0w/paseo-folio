const { buildSync } = require("esbuild"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
function load(entry) {
  const src = buildSync({
    entryPoints: ["server/" + entry + ".ts"],
    write: false,
    bundle: true,
    platform: "node",
    external: ["@getpaseo/plugin", "@getpaseo/plugin/server"],
  }).outputFiles[0].text;
  const m = { exports: {} };
  new Function("module", "require", src)(m, (id) =>
    id.startsWith("@getpaseo/plugin")
      ? { defineRpc: (x) => x, defineAgentTool: (x) => x }
      : require(id),
  );
  return m.exports;
}
(async () => {
  const { search } = load("search"),
    root = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "folio-"));
  try {
    fs.cpSync("tests/fixtures/search", root, { recursive: true });
    for (let f of ["a.md", ".hidden.md"])
      fs.writeFileSync(path.join(root, f), "first\nSearchMe");
    if (process.platform !== "win32")
      fs.symlinkSync(path.join(root, "a.md"), path.join(root, "alias.md"));
    assert.equal(
      (await search(root, "费用")).hits.filter((h) => h.location !== "文件名")
        .length,
      4,
    );
    assert.equal((await search(root, "folio")).hits[0].location, "第 1 页");
    const hit = (await search(root, "searchme")).hits;
    assert.deepEqual(
      hit.map((x) => x.path),
      ["a.md"],
    );
    assert.equal(hit[0].location, "第 2 行");
    fs.writeFileSync(path.join(root,"records.csv"),Array.from({length:15},(_,i)=>"project,"+i).join("\n"));
    const groups=(await search(root,"project")).hits.find(r=>r.path==="records.csv");
    assert.equal(groups.segments.length,11);
    assert.equal(groups.segments[10].location,"第 12 行");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  let flag = false,
    hook,
    calls = 0;
  load("search-service").registerSearch(
    { handle() {}, addHook: (_, fn) => (hook = fn) },
    {
      search: async () => {
        calls++;
        return { hits: [{path:"report.md",location:"line 1",excerpt:"first",segments:[{location:"line 2",excerpt:"second"}]}] };
      },
    },
  );
  const ctx = {
    signal:new AbortController().signal,
    paseo: {
      agents:{ref:()=>({refresh:async()=>({agent:{metadata:{}}})})},
      workspaces: {
        ref: () => ({
          refresh: async () => ({
            metadata: { "folio.search": flag },
            workspaceDirectory: "/work",
          }),
        }),
      },
    },
    agent: { id:"a",workspaceId: "w", cwd: "/work" },
  };
  const request = {
    workspaceId: "w",
    agentId:"a",metadata:{},
    cwd: "/work",
    tools: [],
    capabilities: { tools: true, disabledTools: [] },
    purpose: "interactive",
  };
  assert.equal(await hook({ request }, ctx), undefined);
  flag = true;
  for (const patch of [
    { background: true },
    { cwd: "/else" },
    { tools: [{ name: "folio_search" }] },
    { capabilities: { tools: false } },
  ])
    assert.equal(
      await hook({ request: { ...request, ...patch } }, ctx),
      undefined,
    );
  const [tool] = (await hook({ request }, ctx)).tools;
  const reply = await tool.execute({ query: "abc" }, ctx);
  assert.deepEqual(JSON.parse(reply.text).hits,[{path:"report.md",location:"line 1",excerpt:"first"}]);
  flag = false;
  assert.equal((await tool.execute({ query: "abc" }, ctx)).isError, true);
  assert.equal(calls, 1);
  console.log("search OK");
})();
