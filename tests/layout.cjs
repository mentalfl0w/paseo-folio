const assert = require("node:assert/strict");
const mod = { exports: {} };
new Function(
  "module",
  require("esbuild").buildSync({
    entryPoints: ["office/layout.mjs"],
    bundle: true,
    format: "cjs",
    write: false,
  }).outputFiles[0].text,
)(mod);
const layout = (mergedRanges, columns = []) =>
  mod.exports.sheetLayout({ mergedRanges, columns }, [["x"]]);
const a = layout(
  ["A1:D1", "A2:A4"],
  [
    { min: 1, max: 1, width: 19 },
    { min: 2, max: 3, width: 11 },
  ],
);
assert.deepEqual(a.widths, [162, 94, 94, 112]);
assert.equal(a.height, 4);
assert.equal(a.merges.get("1:1").colSpan, 4);
assert.equal(a.merges.get("2:1").rowSpan, 3);
assert.equal(a.merges.get("3:1"), null);
assert.throws(() => layout(["A1:C2", "B2:D3"]));
assert.throws(() => layout(["A1:XFD1048576"]));
assert.deepEqual(
  layout([], [{ min: 1, max: 999999, width: 9999 }]).widths,
  [360],
);
console.log("8 layout assertions passed");
