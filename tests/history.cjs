// Offline component test with an in-memory host. No credentials, files or server.
const assert = require("node:assert/strict");
const js = require("esbuild").buildSync({
  entryPoints: ["client/activity.tsx"],
  bundle: true,
  packages: "external",
  write: false,
  format: "cjs",
  jsx: "transform",
}).outputFiles[0].text;
const mod = { exports: {} },
  state = [],
  metadata = {};
let idx = 0,
  effect;
const react = {
  createElement: (tag, props, ...children) => ({ tag, props, children }),
  useState: (v) => {
    const n = idx++;
    if (!(n in state)) state[n] = v;
    return [state[n], (x) => (state[n] = x)];
  },
  useEffect: (f) => (effect = f),
};
const agent = {
  id: "a",
  hostId: "h",
  workspaceId: "w",
  cwd: "/sample",
  title: "修改摘要",
  provider: "test",
  status: "closed",
};
const entries = ["初稿", "更正金额"].flatMap((text, i) => [
  {
    seqStart: 1 + i * 2,
    seqEnd: 1 + i * 2,
    item: { type: "user_message", text },
  },
  {
    seqStart: 2 + i * 2,
    seqEnd: 2 + i * 2,
    item: {
      type: "tool_call",
      status: "completed",
      detail: { type: "write", filePath: "摘要.md" },
    },
  },
]);
const api = {
  agents: {
    ref: () => ({
      queue: { subscribe: () => () => {} },
      timeline: { refetch: async () => ({ entries, agentId: "a" }) },
    }),
  },
  workspaces: {
    ref: () => ({ setMetadata: async (v) => Object.assign(metadata, v) }),
  },
};
const sdk = {
  defineRpc: x=>x,
  useRpc: () => async () => ({paths:[],moves:{},ids:{},partial:false}),
  usePaseo: () => api,
  useAgents: (query) => [agent].filter(query.where),
  useAgent: () => agent,
  useWorkspace: (_, fn) => (fn ? fn({directory:"/sample",metadata}) : { metadata }),
  useWorkspaceLayout: () => ({}),
  View: "view",
  Text: "text",
  Pressable: "button",
  Icon: "icon",
};
sdk.jsx = sdk.jsxs = (tag, props) => ({ tag, props, children: props.children });
new Function("module", "require", js)(mod, (id) =>
  id === "react" ? react : id === "zod" ? require(id) : sdk,
);
function render() {
  idx = 0;
  const buttons = [];
  function walk(n) {
    if (Array.isArray(n)) return n.map(walk).join("");
    if (!n || typeof n !== "object") return String(n ?? "");
    if (typeof n.tag === "function") return walk(n.tag(n.props));
    const label = walk(n.children);
    if (n.tag === "button") buttons.push({ label, click: n.props.onPress });
    return label;
  }
  const text = walk(
    mod.exports.Activity({
      host: { id: "h" },
      theme: { colors: {} },
      term: "",
    }),
  );
  return {
    text,
    press: (s) => buttons.find((b) => b.label.includes(s)).click(),
  };
}
(async () => {
  assert.match(render().text, /已关闭 · 历史/);
  render().press("查看请求");
  render();
  effect();
  await new Promise((r) => setImmediate(r));
  assert.match(render().text, /已载入 2 条请求/);
  assert.match(render().text, /会话已关闭，仅查看历史请求/);
  await render().press("加入成果");
  render().press("较早请求");
  assert.match(render().text, /后续请求再次写入了 摘要.md/);
  await render().press("加入成果");
  assert.deepEqual(
    Object.values(metadata).map((v) => v.source.turn),
    [3, 1],
  );
  await render().press("移出成果");
  render().press("最近请求");
  assert.match(render().text, /移出成果/);
  console.log("offline history component passed");
})();
