const assert = require("node:assert/strict");
const fs = require("node:fs/promises"),
  { join } = require("node:path");
const src = require("esbuild").buildSync({
  entryPoints: ["server/archive.ts"],
  platform: "node",
  bundle: true,
  write: false,
}).outputFiles[0].text;
const m = { exports: {} };
new Function("module", "require", src)(m, require);
const { archive, inspect, readCurrent } = m.exports;
(async () => {
  const h = await fs.mkdtemp(join(require("node:os").tmpdir(), "folio-test-"));
  try {
    const w = join(h, "demo");
    await fs.mkdir(w);
    const alias = join(h, "alias"), host = join(h, "host");
    await fs.mkdir(host);
    await fs.symlink(await fs.realpath(host), alias, "junction");
    const home = join(alias, "home");
    const a = archive(home),
      f = join(w, "a.md"),
      call = (op) => a("w", w, "a.md", op);
    await fs.writeFile(f, "test");
    assert.deepEqual(await inspect(w, "a.md"), { status: "ready", size: 4 });
    assert.equal((await readCurrent(w, "a.md")).toString(), "test");
    assert.equal((await inspect(w, "gone.pdf")).status, "missing");
    await assert.rejects(readCurrent(w, "../escape.txt"));
    assert.equal((await call("auto")).rows.length, 0);
    await Promise.all([call("save"), call("save")]);
    const id = (await call("list")).rows[0].id;
    assert.equal((await call("list")).rows.length, 1);
    assert.equal((await a("w2", w, "a.md", "list")).rows.length, 0);
    await assert.rejects(a("w", w, "../escape.md", "save"));
    await fs.symlink(f, join(w, "link.md"));
    assert.equal((await inspect(w, "link.md")).status, "blocked");
    await assert.rejects(readCurrent(w, "link.md"));
    await assert.rejects(a("w", w, "link.md", "save"));
    await fs.link(f, join(w, "hard.md"));
    await assert.rejects(readCurrent(w, "hard.md"));
    await assert.rejects(call("save"));
    await fs.unlink(join(w, "hard.md"));
    await fs.writeFile(f, "updated");
    await call("pause");
    assert.equal((await archive(join(host, "home"))("w", w, "a.md", "list")).paused, true);
    await call("auto");
    assert.equal((await call("list")).rows.length, 1);
    await call("resume");
    await a("w", w, "a.md", "auto", { agent: "a", turn: "t" });
    assert.equal((await call("list")).rows[0].turn, "t");
    await fs.unlink(f);
    assert.equal(
      (
        await archive(join(host, "home"))("w", w, "a.md", "copy", undefined, id)
      ).bytes.toString(),
      "test",
    );
    for (let i = 0; i < 11; i++) {
      await fs.writeFile(f, String(i));
      await call("save");
    }
    assert.equal((await call("list")).rows.length, 10);
    await assert.rejects(a("w", w, "a.md", "copy", undefined, id));
    await fs.writeFile(f, Buffer.alloc(5242881));
    assert.equal((await inspect(w, "a.md")).status, "large");
    await assert.rejects(readCurrent(w, "a.md"));
    await assert.rejects(call("save"));
    const unsafe = join(h, "unsafe");
    await fs.mkdir(unsafe);
    await fs.symlink(w, join(unsafe, "folio-history-v1"), "junction");
    await assert.rejects(archive(unsafe)("w", w, "a.md", "save"), /版本目录无效/);
    console.log("host archive passed");
  } finally {
    await fs.rm(h, { recursive: true, force: true });
  }
})();
