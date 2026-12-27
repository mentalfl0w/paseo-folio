import {cardWidth} from "./attachment-layout";
import {readerTitle} from "./reader-target";
// Paseo Web 0.22.4. Only enhance a known control adjacent to our own mounted UI.
// No writes to global settings, drafts, key bindings or other plugins' nodes.
const inputSelector='[data-testid="message-input-root"] textarea[data-composer-input]';
import {tr} from "./lang";
const defaults=new Set([
  "Message the agent, tag @files, or use /commands and /skills",
  "Message, @files, /commands","Message @files, /commands",
  "给智能体发消息，标记 @files，或使用 /commands 和 /skills","发消息，@files，/commands",
]);
import type {PluginHostProps} from "@getpaseo/plugin/client";
import {palette} from "./visual";
export function enhanceInput(anchor:HTMLElement,colors?:PluginHostProps["theme"]["colors"],size?:PluginHostProps["theme"]["fontSize"]){
  if(typeof MutationObserver==="undefined"||!anchor?.closest)return;
  const prompt=tr("接下来想怎么做？","What’s next?");
  let scope:HTMLElement|null=anchor.parentElement;
  // Never choose a composer by focus or document order. Stop at a shared pane.
  for(let i=0;scope&&i<16;i++,scope=scope.parentElement){
    if(scope.matches('body,html,[data-testid="agent-chat-scroll"]')||scope.querySelector('[data-testid="agent-list-panel"]'))return;
    const roots=scope.querySelectorAll('[data-testid="message-input-root"]');
    if(roots.length>1)return;
    if(!roots.length)continue;
    let owned:HTMLTextAreaElement|undefined,prev="";
    const container=scope;
    // Use the documented composer for all actions. This removable skin targets
    // just its Web root, never children belonging to other composer plugins.
    let skin:HTMLStyleElement|undefined,root:HTMLElement|null=null;
    function decorate(field:HTMLTextAreaElement){
      root=field.closest?.<HTMLElement>('[data-testid="message-input-root"]')??null;
      if(!root)return;
      skin=field.ownerDocument.createElement("style");
      const v=colors&&palette(colors);
      const content=size?.content??15,ui=size?.base??14;
      const pane='[data-folio-chat]:has([data-folio-input])';
      const chat=pane+' [data-testid="agent-chat-scroll"]';
      const prose=chat+' [data-testid="assistant-message"]';
      const pill='[data-testid="composer-plugin-resource-attachment-pill"]';
      const labels='button:is([aria-label*="摘录"],[aria-label*="Excerpt"],[aria-label*="文件路径"],[aria-label*="File path"])';
      const resource=pill+':has(svg.lucide-quote):has('+labels+')';
      const file=':is([data-testid="composer-file-attachment-pill"],[data-testid="composer-image-attachment-pill"])';
      const card=':is([data-folio-input],[data-folio-list]) '+file;
      const withQuote=':is(:has('+file+'),:has('+pill+' svg.lucide-quote):has('+pill+' '+labels+'))';
      const quote=':is([data-folio-input] '+resource+','+card+')';
      const line='[data-folio-input] [data-testid="attachment-line"]'+withQuote;
      skin.textContent=`
        ${prose} :is(p,li),${chat} [data-testid="user-message"] [data-message-text="true"] {
          font-size:${content}px!important;line-height:1.65!important;overflow-wrap:anywhere;
        }
        ${prose} .enrm-text>p:not(:last-child){margin-bottom:.85em!important}
        ${prose} :is(h1,h2,h3,h4){line-height:1.4!important;text-wrap:pretty;overflow-wrap:anywhere}
        ${prose} blockquote{border-left:3px solid ${v?.line||"currentColor"}!important;padding-inline:1em!important;margin-inline:0!important}
        ${prose} pre{white-space:pre;overflow-wrap:normal;overscroll-behavior-x:contain}
        ${prose} :is(th,td){overflow-wrap:anywhere}
        [data-folio-input] textarea[data-composer-input]{line-height:1.5!important;caret-color:${v?.ink||"auto"}}
        [data-folio-input]${withQuote} textarea[data-composer-input]{margin-top:8px!important}
        /* Native single-line trays clip the second line of a reference. */
        ${line},${line}>div${withQuote},[data-folio-input] [data-testid="composer-attachment-tray"]${withQuote}{height:auto!important;min-height:46px!important}
        ${line}{overflow-x:auto!important;overscroll-behavior:contain;max-height:min(26vh,164px)!important;overflow-y:auto!important}
        ${line}>div${withQuote}{align-items:center!important;flex-wrap:wrap!important;row-gap:6px!important}
        ${chat} [data-testid="user-message"] [data-testid="attachment-line"] button:has(svg.lucide-file-text){min-height:44px!important}
        ${quote}{height:auto!important;min-height:46px!important;max-width:100%!important;border-left:3px solid ${v?.muted||"currentColor"}!important;border-radius:9px!important;background:${v?.soft||"transparent"}!important}
        ${quote} button:first-child {height:auto!important;min-width:0!important;max-width:min(520px,64vw)!important;display:grid!important;grid-template-columns:auto minmax(0,1fr);column-gap:8px;row-gap:2px;padding-block:7px!important}
        ${quote} button:first-child>div:first-child{grid-row:1/3}
        ${quote} button:first-child div[dir="auto"] {font-size:${ui}px!important;line-height:1.4!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block!important}
        ${quote} button:first-child div[dir="auto"]:last-child{font-size:${size?.sm??12}px!important;color:${v?.muted||"inherit"}!important}
        ${quote} button:last-child {min-width:42px!important;min-height:44px!important}
        ${quote} button:last-child svg {width:17px!important;height:17px!important}
        [data-folio-list]:has(${file}):not(:has(> :not(${file}))){display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,${cardWidth(ui)}px),1fr));gap:8px!important;padding:8px;box-sizing:border-box}
        ${line}>div${withQuote}{gap:8px!important}
        ${card}{width:${cardWidth(ui)}px!important;min-height:52px!important;border:1px solid ${v?.line||"currentColor"}!important;border-left:3px solid ${v?.muted||"currentColor"}!important}
        [data-folio-list] ${file}{width:100%!important}
        ${card}>button:first-child{flex:1!important;padding-inline:10px 0!important;align-items:center!important}
        ${card}>button:last-child{width:44px!important}
        ${card} [data-folio-size]::after{content:" · " attr(data-folio-size)}
        ${card}>button:first-child>div:nth-child(2):not([dir]){display:contents!important}
        ${card}>button:first-child>div:first-child{grid-column:1;grid-row:1/3;align-self:center}
        ${card}>button:first-child div[dir="auto"]{grid-column:2;justify-self:stretch;text-align:left;min-width:0!important}
        ${line}>div${withQuote}{width:100%!important;max-width:100%!important}
        ${card}>button:first-child{grid-template-rows:auto auto!important;row-gap:0!important;padding-block:6px!important}
        ${card}>button:last-child{min-width:44px!important}
        [data-folio-input] [data-testid="composer-attachment-tray"]:has([data-folio-fold-files]){flex-direction:column!important;align-items:stretch!important;height:auto!important;gap:6px}
        [data-folio-input] [data-folio-fold-files]{align-self:flex-start;min-height:44px;padding:0 12px;border:0;border-radius:10px;background:${v?.soft||"transparent"};color:${v?.ink||"inherit"};font:inherit;font-size:${ui}px;cursor:pointer}
        [data-folio-fold-files]::after{display:inline-block;margin:0 4px 3px 12px;content:"";width:6px;height:6px;border-right:1.5px solid;border-bottom:1.5px solid;transform:rotate(45deg)}
        [data-folio-fold-files][aria-expanded=true]::after{transform:rotate(225deg);margin-bottom:0}
        ${line}[data-folio-collapsed=true]{height:0!important;min-height:0!important;overflow:hidden!important;visibility:hidden!important}
        ${line}[data-folio-collapsed=false]{max-height:${2*Math.max(54,Math.ceil(15+ui*1.4+(size?.sm??12)*1.4))+8}px!important}
        [data-folio-input] [data-testid="composer-attachment-tray"]{container-type:inline-size}
        @container (max-width:559px){${card}{width:100%!important}}
        [data-folio-sent]{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;margin-top:6px;max-width:100%}
        [data-folio-sent] button{border:1px solid ${v?.line||"currentColor"};background:${v?.soft||"transparent"};color:${v?.ink||"inherit"};font:inherit;font-size:${ui}px;min-height:44px;padding:6px 12px;max-width:min(100%,24em);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;border-radius:9px}
        [data-folio-sent] button:hover{border-color:currentColor}
        /* Only fold the known Paseo row adjacent to our own footer. Leave plugin items in place. */
        ${chat} [data-testid="plugin-chat-footer-items"]:has(+ [data-testid="turn-footer"] [data-testid="assistant-fork-menu-trigger"]) [data-testid="folio-answer-actions"] :is([data-testid="folio-native-folded"],[data-testid="folio-native-open"]) {display:flex!important}
        ${chat} [data-testid="plugin-chat-footer-items"]:has([data-testid="folio-answer-actions"]):not(:has([data-testid="folio-native-open"])) + [data-testid="turn-footer"]:has([data-testid="assistant-fork-menu-trigger"]) {display:none!important}
        ${pane}:has([data-testid="folio-composer-large"]) :is([data-testid="assistant-message"] :is(p,li), [data-testid="user-message"] [data-message-text="true"]) {
          font-size:${content+3}px!important;line-height:1.65!important;
        }
        ${prose} :is(table,pre){max-width:100%;overflow-x:auto}
        /* Paseo overlays its tool strip on the viewport while reading earlier messages. */
        ${pane}:has([data-testid="scroll-to-bottom-button"]) [data-testid="agent-chat-scroll"] {
          mask-image:linear-gradient(to bottom,black max(0px,100% - var(--folio-strip,42px) - 12px),transparent calc(100% - var(--folio-strip,42px)));
        }
        ${pane} [data-testid="scroll-to-bottom-button"]{border-radius:22px!important;box-shadow:0 2px 10px #0002;min-width:42px;min-height:42px}
        ${pane}[data-folio-new] [data-testid="scroll-to-bottom-button"]{width:auto!important;flex-direction:row!important;padding-inline:10px!important;gap:4px}
        ${pane}[data-folio-new] [data-testid="scroll-to-bottom-button"]::after{content:"${tr("新内容","New reply")}";white-space:nowrap;font-size:${size?.sm??12}px;color:${v?.ink||"inherit"}}
      `;
      field.ownerDocument.head.append(skin);
      root.setAttribute("data-folio-input","");
    }
    function release(){
      root?.removeAttribute("data-folio-input");skin?.remove();skin=undefined;root=null;
      if(owned?.placeholder===prompt)owned.placeholder=prev;
      owned=undefined;
    }
    function sync(){
      const fields=container.querySelectorAll<HTMLTextAreaElement>(inputSelector);
      if(fields.length!==1||!container.contains(anchor)){release();return;}
      const field=fields[0];
      if(field!==owned)release();
      if(owned===field&&field.placeholder===prompt)return;
      if(!defaults.has(field.placeholder)){release();return}
      if(!root)decorate(field);
      prev=field.placeholder;owned=field;
      field.placeholder=prompt;
    }
    const observer=new MutationObserver(sync);
    observer.observe(container,{childList:true,subtree:true,attributes:true,attributeFilter:["placeholder"]});
    sync();
    return ()=>{observer.disconnect();release();};
  }
}
export function foldFooter(anchor:HTMLElement){
  const panel=anchor?.closest?.('[data-testid="agent-list-panel"]');
  if(!panel)return;
  const footer=panel.querySelector('[data-testid="sidebar-footer"]');
  if(!footer?.querySelector('[data-testid="sidebar-footer-bottom-line"]'))return;
  const style=anchor.ownerDocument.createElement("style");
  // "More tools" restores native shortcuts and both optional gallery links.
  const panelRoot='[data-testid="agent-list-panel"]:has([data-testid="folio-fold-tools"]):has([data-testid="folio-navigation"])';
  const root='[data-testid="agent-list-panel"]:has([data-testid="folio-fold-tools"]) [data-testid="sidebar-footer"]';
  // Limit the reversible Git shortcuts to a desktop pane with Folio's own composer.
  const tabs='[data-testid="wide-shell"]:has([data-testid="folio-fold-tools"]) [data-testid="workspace-pane-main"]:has([data-testid^="folio-composer"]) [data-testid="workspace-tabs-row"]';
  const dock='[data-testid="wide-shell"]:has([data-testid="folio-fold-tools"]) [data-testid="workspace-pane-main"]:has(:is([data-testid="folio-composer"],[data-testid="folio-composer-large"])) [data-testid="composer-dock-header"]';
  style.textContent=`
    ${tabs}:has(button[data-testid^="workspace-tab-agent_"]) {min-height:40px!important}
    ${tabs} button[data-testid^="workspace-tab-agent_"] {min-height:34px!important;max-width:clamp(148px,16vw,230px)!important;border-radius:7px!important}
    ${tabs} button[data-testid^="workspace-tab-agent_"][aria-selected="true"] {font-weight:600!important;box-shadow:inset 0 -2px currentColor}
    ${dock} button:is([data-testid="changes-primary-cta"],[data-testid="changes-primary-cta-caret"],[data-testid="workspace-open-in-editor-primary"],[data-testid="workspace-open-in-editor-caret"],[data-testid="workspace-scripts-button"]),
    ${panelRoot} [data-testid^="worktree-setup-callout-"],
    ${panelRoot} :is([data-testid="sidebar-search"],[data-testid="sidebar-global-new-workspace"],[data-testid="sidebar-add-project"]) {display:none!important}
    ${root} [data-testid="sidebar-footer-bottom-line"] > :is([data-testid="sidebar-hosts-trigger"],[data-testid="sidebar-schedules"],[data-testid="sidebar-archived"],[data-testid="sidebar-usage-icon"]),
    ${root} [data-testid="sidebar-footer-bottom-line"] :is([data-testid="sidebar-help"],[data-testid="sidebar-settings"]),
    ${root} [data-testid="sidebar-usage"] {display:none!important}
  `;
  anchor.ownerDocument.head.append(style);
  return ()=>style.remove();
}

// There is no directory picker on the plugin API. Keep path entry independent.
export function browseFolders(anchor:HTMLElement|null){
 const panel=anchor?.closest?.('[data-testid="agent-list-panel"]');
 const trigger=panel?.querySelector<HTMLElement>('[data-testid="sidebar-add-project"]');
 if(!trigger)return false;
 trigger.click();
 return true;
}

// Paseo 0.22 resets tab.setTitle when a background reader is unmounted.
// Match only Folio reader buttons whose host label reverted to the default.
export function readerLabels(paths:readonly string[]){
 if(!paths.length||typeof document==="undefined"||typeof MutationObserver==="undefined")return;
 const prefix="workspace-tab-plugin_key_workspace_11_paseo-folio_6_reader_";
 const names=new Map(paths.map(path=>[prefix+path.length+"_"+path,path]));
 const undo=new Map<HTMLElement,()=>void>();
 function sync(){
  for(const [button,restore] of undo)if(!button.isConnected){restore();undo.delete(button)}
  for(const button of document.querySelectorAll<HTMLElement>('[data-testid="wide-shell"] [data-testid="workspace-tabs-row"] button[data-testid^="'+prefix+'"]')){
   const path=names.get(button.dataset.testid??"");
   const original=button.getAttribute("aria-label");
   if(!path||!original||!["Folio 阅读","Folio reading"].includes(original))continue;
   const leaf=Array.from(button.querySelectorAll('div[dir="auto"]')).find(n=>!n.children.length&&n.textContent===original)?.firstChild;
   if(!leaf||leaf.nodeType!==3)continue;
   const name=readerTitle(path);
   const title=button.getAttribute("title");
   leaf.nodeValue=name;
   button.setAttribute("aria-label",path);
   if(!title)button.setAttribute("title",path);
   undo.set(button,()=>{
    if(leaf.nodeValue===name)leaf.nodeValue=original;
    if(button.getAttribute("aria-label")===path)button.setAttribute("aria-label",original);
    if(!title&&button.getAttribute("title")===path)button.removeAttribute("title");
   });
  }
 }
 const observer=new MutationObserver(sync);
 for(const row of document.querySelectorAll('[data-testid="wide-shell"] [data-testid="workspace-tabs-row"]')){
  observer.observe(row,{subtree:true,childList:true,attributes:true,attributeFilter:["aria-label"]});
 }
 sync();
 return ()=>{observer.disconnect();undo.forEach(restore=>restore())};
}
