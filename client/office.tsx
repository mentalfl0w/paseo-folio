import {tr} from "./lang";
import {uiSize} from "./visual";
import {Desk} from "./desk";
import {Backups} from "./protection-panel";
import {useReading} from "./reading";
import {useInlineReview} from "./inline-review";
import {EditorModes,type Switch} from "./editor-modes";
import {FreePresentationEditor} from "./free-presentation";
import { pdfRenderer } from "./pdf-renderer";
import {FreeSheetEditor} from "./free-sheet";
import {SheetEditor} from "./sheet-editor";
import React, { useMemo, useState } from "react";
import { Text, View, Pressable } from "react-native";
import {
  useFileBytes,
  type PluginFilePanelProps,
} from "@getpaseo/plugin/client";
import { HtmlFrame } from "@getpaseo/plugin/client/ui";
import { officeRenderer } from "./office-renderer";
export function OfficePanel(p: PluginFilePanelProps) {
  const [edit,setEdit]=useState<false|"values"|"free">(false);
  if (p.file.size > 8 * 1024 * 1024)
    return (
      <Text style={{ color: p.theme.colors.foreground }}>
        {tr("文件超过 8 MB 预览限制","Exceeds 8 MB preview limit")}</Text>
    );
  if((p.file.extension==="xlsx"||p.file.extension==="pptx")&&p.layout.platform==="web"&&p.file.size<=5*1024*1024){
    const sheet=p.file.extension==="xlsx";
    const switchMode:NonNullable<Switch["switchMode"]>=m=>setEdit(m==="free"?"free":m==="review"&&sheet?"values":false);
    const props={...p,switchMode,exit:()=>setEdit(false)};
    if(edit==="free")return sheet?<FreeSheetEditor {...props}/>:<FreePresentationEditor {...props}/>;
    if(edit==="values"&&sheet)return <SheetEditor {...props}/>;
    return <Preview {...p} switchMode={switchMode}/>;
  }
  return <Preview {...p} />;
}
function Preview(props: PluginFilePanelProps & Switch) {
  const {file,theme,switchMode}=props;
  const [protect,show]=useState(false);
  const reading=useReading(props);
  const state = useFileBytes(file);
  const bytes = state.status === "ready" ? state.bytes : null;
  const html = useMemo(()=>officeHtml(bytes,file.extension),[bytes,file.extension]);
  const review=useInlineReview(props,html,bytes);
  if(protect)return <Backups {...props} close={()=>show(false)}/>;
  if(switchMode&&review.panel)return review.panel;
  return <Desk {...props} reading={reading}><View style={{flex:1,minHeight:0}}>
    {switchMode&&<EditorModes theme={theme} mode="read" kind={file.extension==="xlsx"?"sheet":"presentation"} switchMode={switchMode}>{review.trigger}<Pressable accessibilityRole="button" onPress={()=>show(true)} style={{padding:8}}><Text style={{fontSize:uiSize(theme,13),color:theme.colors.foreground}}>{tr("文件保护","File history")}</Text></Pressable></EditorModes>}
    {html ? (
    <HtmlFrame ref={reading.frame} html={html+reading.script} onMessage={reading.receive} fill scrollEnabled />
  ) : (
    <Text style={{ color: theme.colors.foreground }}>
      {state.status === "loading" ? tr("读取中…","Loading…") : tr("无法读取文件","Cannot read file")}
    </Text>
  )}</View></Desk>;
}

export function officeHtml(bytes:Uint8Array|null,extension:string){
    if (!bytes || bytes.length > 8388608) return "";
    let raw = "";
    for (let i = 0; i < bytes.length; i += 8192)
      raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${extension === "pptx" ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; media-src data: blob:; connect-src 'none'; worker-src blob:; base-uri 'none'; form-action 'none'">` : ""}<style>body{margin:0;color:#223635;background:#f7f9fa;font:14px/1.6 system-ui}nav{display:flex;align-items:center;gap:8px;padding:14px 18px;background:white;overflow:auto;border-bottom:1px solid #dae3df}button{white-space:nowrap;padding:7px 14px;border:none;border-radius:6px;background:transparent;cursor:pointer;font:inherit}.current{background:#eaf4ef;color:#185C49;font-weight:bold}main{padding:0 18px 30px;overflow:auto}table{font-size:15px;table-layout:fixed;border-collapse:collapse;background:white}td,th{padding:12px 10px;border:1px solid #dce4e1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}th{min-width:24px;background:#f4f7f6;color:#627670;font-weight:400}tr:first-child td{background:#e1efe9;font-weight:600}td[colspan],td[rowspan]{text-align:center;background:#eef6f1;font-weight:600}tbody tr:first-child td[colspan]{font-size:18px;padding:16px}section{max-width:760px;margin:20px auto;padding:clamp(16px,4vw,42px);background:white;border:1px solid #dce4e1;border-radius:10px;overflow-wrap:anywhere}small{color:#217254}h2{font-size:22px;margin:12px 0}p{color:#576965}@media(max-width:710px){main{padding:0 10px 20px}td,th{padding:8px 4px;font-size:12px;min-width:0}tbody tr:first-child td[colspan]{font-size:16px}p{font-size:12px}}
body:has(.presentation-root){background:#f2f4f3;color:#263b34}
.presentation-bar{padding:9px 16px;gap:7px;position:sticky;top:0;z-index:3;overflow-x:auto}
.presentation-bar strong{font-size:14px;margin-right:8px}.presentation-bar button{border:1px solid #dce4df;padding:6px 12px;border-radius:7px}.presentation-bar button:disabled{opacity:.35;cursor:default}.page-meter{font-size:12px;white-space:nowrap;min-width:45px;text-align:center}.toolbar-spacer{flex:1}
.presentation-root{display:grid;grid-template-columns:166px minmax(0,1fr);padding:0;min-height:calc(100vh - 51px);overflow:visible;gap:0}
.slide-rail{display:flex;flex-direction:column;gap:9px;padding:14px 10px;background:#f9faf9;border-right:1px solid #d8dfda;overflow:auto;max-height:calc(100vh - 51px);position:sticky;top:51px;box-sizing:border-box}
.slide-thumb{padding:6px;text-align:left;flex:none;min-width:0;color:#345044;border:1px solid transparent;border-radius:8px;font-weight:400;background:none;white-space:normal}.slide-thumb.current{border-color:#378777;background:#e4efea}.thumb-label{display:block;font-size:11px;line-height:1.4;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.thumb-fallback{min-height:56px;display:grid;place-items:center;background:white;border:1px solid #dde4df;font-size:11px}
.slide-scene{display:flex;flex-direction:column;align-items:center;padding:28px clamp(12px,3vw,36px);min-width:0;gap:12px}.slide-scene>.upstream-slide{width:100%;max-width:1140px;min-width:0;box-shadow:0 6px 20px #1c33241c;background:white}.upstream-thumb{width:100%;min-height:46px;overflow:hidden;background:white;pointer-events:none}.upstream-slide[hidden],.slide-outline[hidden]{display:none!important}.slide-canvas{width:100%;max-width:1140px;box-shadow:0 6px 20px #1c33241c;border:1px solid #d4dbd7}
.upstream-slide{width:100%;max-width:1140px;min-width:0;box-shadow:0 6px 20px #1c33241c;background:white}.upstream-thumb{width:100%;min-height:46px;overflow:hidden;background:white;pointer-events:none}.upstream-slide[hidden],.slide-outline[hidden]{display:none!important}.slide-canvas{width:100%;min-width:0;position:relative;overflow:hidden;background:white;box-sizing:border-box}.slide-surface{position:absolute;top:0;left:0;transform-origin:top left;overflow:hidden}
.slide-object{position:absolute;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;line-height:1.18;font-family:Arial,sans-serif}.slide-paragraph{line-height:1.18;white-space:pre-wrap;overflow-wrap:anywhere;flex:none;margin:0 0 .3em}
.slide-info{width:100%;max-width:1140px;display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;font-size:12px;color:#466456}.slide-warning{font-size:12px;color:#66766e;margin:0}.slide-outline{width:100%;max-width:850px;box-sizing:border-box;margin:0}
@media(max-width:650px){.presentation-root{display:flex;flex-direction:column}.slide-rail{position:static;max-height:none;flex-direction:row;padding:8px;gap:6px;border-right:0;border-bottom:1px solid #d8dfda}.slide-thumb{width:106px;min-width:106px}.slide-scene{padding:14px 10px}.presentation-bar{padding:8px;gap:4px}.presentation-bar strong{margin-right:2px}.presentation-bar button{padding:5px 9px}.slide-info{gap:3px;font-size:11px}}
body[data-kind=xlsx] main{max-width:1180px;margin:auto;padding:12px 4% 30px}body[data-kind=xlsx] table{box-shadow:0 4px 16px #143c3009;min-width:100%}body[data-kind=xlsx] th{font-size:12px;color:#667972;background:#f2f6f4}body[data-kind=xlsx] tbody tr:hover td{background:#f0f7f4}body[data-kind=xlsx] nav button.current{box-shadow:inset 0 -2px #21745b;background:none;border-radius:0}</style><body data-file="${btoa(raw)}" data-kind="${extension === "pptx" ? "pptx" : "xlsx"}"><nav></nav><main></main><script>${extension === "pdf" ? pdfRenderer : officeRenderer}</script></body>`;
}
