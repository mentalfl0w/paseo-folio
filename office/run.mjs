import {connectReview} from "../review-frame.mjs";
import { sheetLayout } from "./layout.mjs";
import {
  columnLetters,
  openXlsxWorkbook,
  sheetGridRows,
} from "./src/xlsx-workbook.ts";
import { renderPresentation } from "./viewer/presentation.mjs";

const root = document.querySelector("main"),
  bar = document.querySelector("nav");
function add(el, tag, text) {
  const n = document.createElement(tag);
  n.textContent = text;
  el.append(n);
  return n;
}
async function start() {
  const b = Uint8Array.from(atob(document.body.dataset.file), (v) =>
    v.charCodeAt(0),
  );
  if (document.body.dataset.kind === "pptx") {
    await renderPresentation(root,bar,b);
    return;
  }
  const w = await openXlsxWorkbook(b);
  let token = 0,
    layoutEvents;
  async function open(s, btn) {
    layoutEvents?.abort();
    const t = ++token;
    for (const child of bar.children)
      child.className = child === btn ? "current" : "";
    root.textContent = "正在读取…";
    try {
      const data = await w.readSheet(s);
      if (token !== t) return;
      const rows = sheetGridRows(data, { formulas: true, maxCells: 30000 });
      root.textContent = "";
      const { widths, merges, height } = sheetLayout(data, rows);
      add(
        root,
        "p",
        height + " 行 × " + widths.length + " 列　 · 　只读，公式按原文显示",
      );
      const table = add(root, "table", "");
      table.style.width = 48 + widths.reduce((a, b) => a + b, 0) + "px";
      const cols = add(table, "colgroup", "");
      for (const n of [48, ...widths])
        add(cols, "col", "").style.width = n + "px";
      if (widths.length <= 5) {
        const compact = window.matchMedia("(max-width: 710px)");
        const fit = () => {
          table.style.width = compact.matches
            ? "100%"
            : 48 + widths.reduce((a, b) => a + b, 0) + "px";
          const small = [
            30,
            ...widths.map((x) => Math.min(135, Math.max(95, x))),
          ];
          const total = small.reduce((a, b) => a + b, 0);
          Array.from(cols.children).forEach(
            (col, j) =>
              (col.style.width = compact.matches
                ? (100 * small[j]) / total + "%"
                : (j ? widths[j - 1] : 48) + "px"),
          );
        };
        fit();
        layoutEvents = new AbortController();
        compact.addEventListener("change", fit, {
          signal: layoutEvents.signal,
        });
      }
      const head = add(add(table, "thead", ""), "tr", "");
      add(head, "th", "");
      widths.forEach((_, j) => add(head, "th", columnLetters(j + 1)));
      const body = add(table, "tbody", "");
      for (let i = 1; i <= height; i++) {
        const tr = add(body, "tr", "");
        add(tr, "th", i);
        widths.forEach((_, j) => {
          const span = merges.get(i + ":" + (j + 1));
          if (span === null) return;
          const td = add(tr, "td", rows[i - 1]?.[j] ?? "");
          td.dataset.cell=columnLetters(j+1)+i;
          if (span) Object.assign(td, span);
        });
      }
    } catch {
      if (token === t)
        root.textContent = "无法显示此表，可能超出 30,000 个单元格的预览范围。";
    }
  }
  w.sheets.forEach((s) => {
    const btn = add(bar, "button", s.name);
    btn.onclick = () => open(s, btn);
  });
  if (w.omittedSheets) add(bar, "small", "部分工作表未显示");
  await open(w.sheets[0], bar.firstChild);
  connectReview(async(items,index,mark)=>{
    const sheet=items[index].after?.location.split(" · ").slice(0,-1).join(" · ");
    const j=w.sheets.findIndex(s=>s.name===sheet);
    if(j<0)return;
    if(!bar.children[j].classList.contains("current"))await open(w.sheets[j],bar.children[j]);
    const cells=new Map([...root.querySelectorAll("[data-cell]")].map(n=>[sheet+" · "+n.dataset.cell,n]));
    items.forEach(({after},i)=>mark(cells.get(after?.location),i));
  });
}
start().catch(() => (root.textContent = "文件过大、已加密或格式不受支持。"));
