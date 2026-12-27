// Optional presentation only. This module runs inside Folio's isolated file frames.
// No command handlers, document nodes, export logic or global Paseo styles.
const tokens = `
 --fo-accent:#146c4b; --fo-tint:#e4f3eb; --fo-line:#dae5df;
 --fo-muted:#52675e; --fo-workspace:#edf2ef; --fo-panel:#f7faf8;
`;
function style(root,css){
 if(!root)return;
 const element=document.createElement("style");
 element.textContent=css;
 root.append(element);
}
export function wordTheme(doc){
 const root=doc.shadowRoot;
 const dark=document.body.dataset.theme==="dark";
 style(root,`
  :host{ ${tokens} ${dark?"--fo-accent:#87d8b2;--fo-tint:#214739;--fo-panel:#21302b;--fo-muted:#b6cec3;--fo-line:#394b44;--fo-workspace:#19211e;":""} }
  docen-workspace,docen-ribbon,docen-document-area,docen-status-bar {
    --docen-color-canvas:var(--fo-workspace);
    --docen-color-status-bg:var(--fo-panel);
    --docen-color-tab-bg:var(--fo-panel);
    --docen-color-divider:var(--fo-line);
    --docen-color-text-muted:var(--fo-muted);
    --docen-color-accent:var(--fo-accent);
    --docen-color-subtle-background-hover:var(--fo-tint);
    --docen-color-subtle-background-selected:var(--fo-tint);
    --colorBrandBackground:var(--fo-accent);
    --colorCompoundBrandStroke:var(--fo-accent);
    --colorCompoundBrandForeground1:var(--fo-accent);
  }
  docen-document-area {scrollbar-color:var(--fo-line) transparent;scrollbar-width:thin}
  docen-ribbon {--docen-font-size-ribbon:13px}
  docen-ribbon-tab[aria-selected=true]{color:var(--fo-accent);background:var(--fo-tint);border-radius:7px 7px 0 0}
  docen-status-bar{min-height:26px}
 `);
 const bar=root?.querySelector("docen-status-bar");
 style(bar?.shadowRoot,`
   .pages,.pct{color:var(--fo-accent);font-weight:600}
   .zoom .step,.zoom .view-btn[aria-pressed=true]{background:var(--fo-tint);color:var(--fo-accent)}
   .zoom .step:hover{background:var(--fo-accent);color:var(--fo-panel)}
   .left::after{content:attr(data-selection);color:var(--fo-accent);font-weight:600}
   @media(max-width:540px){.left::after{display:none}}
 `);
 const left=bar?.shadowRoot?.querySelector(".left");
 return text=>{if(left)left.dataset.selection=text};
}

// Only Folio owns the footer. Keep the editor's measured dimensions independent
// of status text. Longer messages wrap, leaving the original editor interactive.
export function gridTheme(kind){
 const detail=document.querySelector("#folio-position");
 style(document.head,`
  :root{${tokens}}
  footer{display:flex;align-items:center;gap:14px;padding:7px 14px;
    border-top:1px solid var(--fo-line);background:var(--fo-panel);
    color:var(--fo-muted);font:12px/20px system-ui;font-variant-numeric:tabular-nums}
  footer #status{overflow-wrap:anywhere}
  #folio-position{font-weight:600;color:var(--fo-accent);flex:none}
  #folio-position:empty{display:none}
  @media(max-width:440px){footer{gap:4px 12px;flex-wrap:wrap;padding:5px 9px}}
  #grid :focus-visible:is(button,input,select){outline:2px solid var(--fo-accent);outline-offset:-2px}
  ${kind==="sheet"?sheetStyle:slideStyle}
 `);
 return value=>{detail.textContent=value};
}

// Upgrade-sensitive cosmetic selectors stay here. A missing selector simply
// leaves the installed component's original rendering in place.
const sheetStyle=`
 .luckysheet-bottom-controll-row,.fortune-sheettab-button[role="button"]{display:none!important}
 #grid .fortune-toolbar{background:#fff;border-color:var(--fo-line);color:#203f33}
 #grid :is(.fortune-toolbar-button,.fortune-toolbar-combo){border-radius:7px}
 #grid :is(.fortune-toolbar-button,.fortune-toolbar-combo,.fortune-zoom-button):hover{background:var(--fo-tint)}
 #grid .fortune-name-box-container{background:var(--fo-panel);border-color:var(--fo-line)}
 #grid .fortune-name-box{color:var(--fo-accent);font-weight:600}
 #grid #luckysheet-functionbox-cell:focus{box-shadow:inset 0 -2px var(--fo-accent)}
 #grid .luckysheet-cell-selected{border-color:var(--fo-accent)!important;background-color:rgba(22,125,81,.11)!important}
 #grid .luckysheet-cell-selected-focus{background-color:rgba(22,125,81,.08)}
 #grid .luckysheet-cs-fillhandle{background:var(--fo-accent);border-radius:2px}
 #grid :is(.fortune-col-header-selected,.fortune-row-header-selected){border-color:var(--fo-accent);background-color:rgba(22,125,81,.13)}
 #grid .luckysheet-sheet-area .luckysheet-sheets-item-active{color:var(--fo-accent);background:var(--fo-tint);box-shadow:inset 0 -2px var(--fo-accent);font-weight:600}
 #grid .fortune-zoom-ratio-text{color:var(--fo-accent)}
`;
const slideStyle=`
 .pptxjs-editor{box-sizing:border-box;border:0!important;border-radius:0!important;min-height:0!important;background:var(--fo-workspace)!important}
 #grid .pptxjs-editor-thumbs{background:var(--fo-panel);width:174px;border-color:var(--fo-line)}
 #grid .pptxjs-thumb-active .pptxjs-thumb-frame{outline:2px solid var(--fo-accent)}
 #grid .pptxjs-tb-btn[hidden]{display:none!important}
 #grid .pptxjs-tb-group{max-width:100%;box-sizing:border-box;flex-wrap:wrap}
 @media(max-width:650px){
   #grid .pptxjs-editor-thumbs{width:94px}
   #grid .pptxjs-editor-stage{padding:10px}
   #grid .pptxjs-editor-toolbar{max-height:32%;overflow-y:auto}
 }
 #grid .pptxjs-editor-toolbar{padding:7px 10px;gap:6px;border-color:var(--fo-line);color:#294638}
 #grid .pptxjs-tb-group{border-color:var(--fo-line);gap:4px}
 #grid .pptxjs-tb-btn{height:32px;min-width:32px;border-radius:7px;font-size:14px;color:#294638}
 #grid .pptxjs-tb-btn:is(:hover:not(:disabled),.pptxjs-on){background:var(--fo-tint);border-color:#bedbcb;color:var(--fo-accent)}
 #grid :is(.pptxjs-tb-select,.pptxjs-tb-num,.pptxjs-tb-color){border-color:var(--fo-line);border-radius:6px;height:32px}
 #grid .pptxjs-tb-label{color:var(--fo-muted)}
 #grid .pptxjs-editor-stage{background:var(--fo-workspace)}
 #grid .pptxjs-thumb{border-radius:8px}
 #grid .pptxjs-thumb-active{background:var(--fo-tint)}
 #grid .pptxjs-thumb-active .pptxjs-thumb-num{font-weight:700;color:var(--fo-accent)}
 #grid .pptxjs-thumb-frame{border-color:var(--fo-line);border-radius:5px}
 #grid :is(.pptxjs-editor-overlay,.pptxjs-editor-text,.pptxjs-handle){border-color:var(--fo-accent);outline-color:var(--fo-accent)}
 #grid .pptxjs-editor-overlay{box-shadow:0 0 0 2px #19734f16}
 #grid .pptxjs-handle{border-radius:50%;box-shadow:0 1px 3px #183b2826}
`;
