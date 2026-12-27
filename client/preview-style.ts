export const previewStyle=`
body{margin:0;color:#203830;background:#f2f5f3;font:14px/1.65 system-ui,sans-serif}
nav{display:flex;gap:14px;justify-content:center;align-items:center;position:sticky;top:0;padding:8px 15px;background:white;border-bottom:1px solid #e3e9e6;z-index:4;font-size:13px}
nav:empty{display:none}nav button{border:none;background:#f1f6f4;border-radius:7px;padding:7px 14px;color:#195747;cursor:pointer;white-space:nowrap}
nav button:hover,nav button.current{background:#dbede5;color:#105542}nav button:disabled{opacity:.5;cursor:default}
main{margin:20px auto;width:94%;max-width:1100px}
main>canvas,main>img,main>section,main>.msdoc-root{display:block;box-sizing:border-box;width:100%;background:white;box-shadow:0 2px 12px #162e2410;margin:0 auto 16px}
main>.msdoc-root{padding:clamp(18px,5vw,72px);overflow:auto}
.empty{padding:32px;text-align:center;color:#53655f}
body[data-kind=sheet] nav{justify-content:flex-start;overflow:auto}
body[data-kind=sheet] main{max-width:none;width:auto;margin:16px}
main>table{background:white;border-spacing:0;min-width:100%;border:1px solid #dbe6df;border-radius:10px;overflow:hidden}
main>table :is(th,td){padding:9px 12px;white-space:pre-wrap;min-width:58px;max-width:330px;overflow-wrap:anywhere;border-right:1px solid #e7ede9;border-bottom:1px solid #e7ede9}
main>table th{background:#e8f0ed;font-weight:500;font-size:12px;color:#526c62;min-width:24px}
main>table tbody tr:first-child td{background:#f4f8f6;font-weight:600;color:#174b39}
main>table tbody tr:nth-child(even){background:#fcfdfc}
main>table td.number{text-align:right;font-variant-numeric:tabular-nums}
main>table td[colspan]{text-align:center;font-size:16px;padding:14px}
body{--file-viewer-render-surface-background:#f2f5f3}
small{display:block;text-align:center;margin:12px;color:#576f64}
main>table tr:hover td{background:#edf8f3}
body[data-kind=ofd] main{width:100%;margin:0;max-width:none}main>img[hidden]{display:none}main>details{padding:14px 22px;background:white;border-radius:10px}summary{cursor:pointer;color:#22644e}details p{font-size:17px}details p:first-of-type{font-size:23px;font-weight:600}
`;
