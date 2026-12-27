// Adapted from JerryLiu369/paseo-office-reader 8089d2e8, server/excel-parser.ts
// and client/ExcelViewer.tsx. MIT, see notices/Office-Reader.txt.
import { parseRange } from "./src/xlsx-workbook.ts";
export function sheetLayout(data, rows) {
  let height = rows.length,
    width = rows[0].length;
  const merges = new Map();
  for (const ref of data.mergedRanges) {
    const box = parseRange(ref);
    if (!box || ref.split(":").length !== 2) continue;
    const { firstRow: r, firstColumn: c, lastRow: y, lastColumn: x } = box;
    height = Math.max(height, y);
    width = Math.max(width, x);
    if (height * width > 30000) throw Error("oversize");
    for (let i = r; i <= y; i++)
      for (let j = c; j <= x; j++) {
        const k = i + ":" + j;
        if (merges.has(k)) throw Error("overlapping cells");
        merges.set(
          k,
          i === r && j === c
            ? { rowSpan: y - r + 1, colSpan: x - c + 1 }
            : null,
        );
      }
  }
  const widths = Array(width).fill(112);
  let count = 0;
  for (const col of data.columns) {
    const min = Number(col.min),
      max = Number(col.max),
      w = Number(col.width);
    if (
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      min < 1 ||
      max < min ||
      !Number.isFinite(w) ||
      w <= 0
    )
      continue;
    const px = Math.max(64, Math.min(360, Math.round(w * 8.5)));
    for (let c = min - 1; c < Math.min(width, max); c++) {
      if (++count > 60000) throw Error("oversize");
      widths[c] = px;
    }
  }
  return { widths, merges, height };
}
