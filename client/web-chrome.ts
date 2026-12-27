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
      const content=size?.content??16,ui=size?.base??14;
      const pane='[data-testid^="workspace-pane-"]:has([data-folio-input])';
      const chat=pane+' [data-testid="agent-chat-scroll"]';
      const prose=chat+' [data-testid="assistant-message"]';
      const better=chat+' [data-bctlkind="assistant_message"] [data-bcblock]';
      const quote='[data-folio-input] [data-testid="composer-plugin-resource-attachment-pill"]:has(svg.lucide-quote):has(button:is([aria-label*="摘录"],[aria-label*="Excerpt · "]))';
      skin.textContent=`
        [data-folio-input]:has([data-testid="composer-plugin-resource-attachment-pill"] svg.lucide-quote) textarea[data-composer-input]{margin-top:9px!important}
        ${quote}{min-height:44px!important;max-width:100%!important;border-left:3px solid ${v?.emphasis||"currentColor"}!important;border-radius:9px!important;background:${v?.soft||"transparent"}!important}
        ${quote} button:first-child {min-width:0!important;max-width:min(420px,55vw)!important}
        ${quote} button:first-child div[dir="auto"] {font-size:${Math.max(ui,15)}px!important;line-height:1.4!important}
        ${quote} button:last-child {min-width:40px!important;min-height:40px!important}
        ${quote} button:last-child svg {width:18px!important;height:18px!important}
        /* Only fold the known Paseo row adjacent to our own footer. Leave plugin items in place. */
        ${chat} [data-testid="plugin-chat-footer-items"]:has(+ [data-testid="turn-footer"] [data-testid="assistant-fork-menu-trigger"]) [data-testid="folio-answer-actions"] :is([data-testid="folio-native-folded"],[data-testid="folio-native-open"]) {display:flex!important}
        ${chat} [data-testid="plugin-chat-footer-items"]:has([data-testid="folio-answer-actions"]):not(:has([data-testid="folio-native-open"])) + [data-testid="turn-footer"]:has([data-testid="assistant-fork-menu-trigger"]) {display:none!important}
        ${chat} {--folio-body:${content}px;--folio-leading:1.78}
        ${pane}:has([data-testid="folio-composer-large"]) [data-testid="agent-chat-scroll"] {--folio-body:${content+3}px}
        ${chat} [data-testid="user-message"] [data-message-text="true"] {font-size:${content}px!important}
        [data-folio-input] button:is([data-testid="message-input-attach-button"],[data-testid="combined-model-selector"]){min-height:${Math.max(36,ui+20)}px!important}
        [data-folio-input] [data-testid="message-input-attach-button"]{min-width:38px!important}
        ${prose} :is(p,li), ${better} > div[dir="auto"]:not([role],[data-bccode]):not(:has(button,pre,code,svg)) {
          font-size:var(--folio-body)!important;line-height:var(--folio-leading)!important;overflow-wrap:anywhere;
        }
        ${prose} :is(h1,h2,h3){line-height:1.45!important;text-wrap:balance}
        ${prose} p {margin-block:0 .65em!important}
        ${prose} :is(table,pre){max-width:100%;overflow-x:auto}
        ${pane}:has([data-testid="scroll-to-bottom-button"]) [data-testid="agent-chat-scroll"] {
          mask-image:linear-gradient(to bottom,black max(0px,100% - 88px),transparent calc(100% - 47px));
        }
        ${pane} [data-testid="scroll-to-bottom-button"]{border-radius:22px!important;box-shadow:0 2px 10px #0002;min-width:36px;min-height:36px}
        ${pane}[data-folio-new] [data-testid="scroll-to-bottom-button"]{width:auto!important;flex-direction:row!important;padding-inline:10px!important;gap:4px}
        ${pane}[data-folio-new] [data-testid="scroll-to-bottom-button"]::after{content:"${tr("新内容","New reply")}";white-space:nowrap;font-size:13px;color:${v?.ink||"inherit"}}
        [data-folio-input] button:disabled:is([aria-label="开始听写"],[aria-label="Start dictation"]){display:none!important}
        [data-folio-input] button:has(> [data-testid="context-window-meter"][aria-label*="暂无上下文数据"]){display:none!important}
        ${chat} [data-testid="turn-footer-timing-label"] {font-size:${Math.max(12,ui-1)}px!important}
        [data-folio-input] {background-color:${colors?.surface0||"inherit"}!important;border-radius:20px!important;box-shadow:0 3px 14px #0000000b;border-color:${v?.line||"inherit"}!important}

        [data-folio-input] {box-shadow:0 0 0 1px #758f851f,0 3px 10px #153a300a;transition:box-shadow .15s}
        [data-folio-input]:focus-within {box-shadow:0 0 0 1px #8db8a8,0 3px 14px #153a300f}
        [data-folio-input] :is([data-testid="message-input-attach-button"],[data-testid="combined-model-selector"]) {border-radius:10px!important;background:${v?.soft||"transparent"}!important}
        [data-folio-input] [data-testid="message-input-attach-button"] {min-width:44px;min-height:44px}
        [data-folio-input] [data-testid="combined-model-selector"] {padding-inline:9px!important;min-height:42px}
        [data-testid="plugin-composer-pill-paseo-folio-file-reference"] {min-height:40px!important}
        [data-testid="plugin-composer-pill-paseo-folio-file-reference"] [dir="auto"] {font-size:${Math.max(ui,14)}px!important}
        [data-folio-input] textarea[data-composer-input]{font-size:${Math.max(content,16)}px!important;line-height:1.5!important;caret-color:#248460}
        @media(prefers-reduced-motion:reduce){[data-folio-input]{transition:none}}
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
  style.textContent=`
    ${panelRoot} :is([data-testid="sidebar-search"],[data-testid="sidebar-global-new-workspace"],[data-testid="sidebar-add-project"]) {display:none!important}
    ${root} [data-testid="sidebar-footer-bottom-line"] > :is([data-testid="sidebar-hosts-trigger"],[data-testid="sidebar-schedules"],[data-testid="sidebar-archived"],[data-testid="sidebar-usage-icon"]),
    ${root} [data-testid="sidebar-footer-bottom-line"],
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
