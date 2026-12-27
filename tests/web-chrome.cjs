const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const m={exports:{}};
let update,disconnected=false;
class Observer {
  constructor(fn){update=fn;}
  observe(){disconnected=false}
  disconnect(){disconnected=true;}
}
const src=buildSync({entryPoints:["client/web-chrome.ts"],bundle:true,write:false,format:"cjs",platform:"node"}).outputFiles[0].text;
new Function("module","MutationObserver",src)(m,Observer);
const {enhanceInput,foldFooter}=m.exports;
const zh="给智能体发消息，标记 @files，或使用 /commands 和 /skills";
const en="Message the agent, tag @files, or use /commands and /skills";
const hint="接下来想怎么做？";
const a={placeholder:zh,value:"draft not sent"},b={placeholder:en},other={placeholder:"custom plugin prompt"};
let fields=[a],attached=true;
const parent={matches:()=>false,contains:()=>attached,querySelector:()=>null,querySelectorAll:q=>q.includes("textarea")?fields:[{}]};
const anchor={parentElement:parent,closest:()=>null};
assert.equal(foldFooter(anchor),undefined);
assert.equal(enhanceInput(null),undefined);
const off=enhanceInput(anchor);
assert.equal(a.placeholder,hint);
fields=[b];update();
assert.equal(a.placeholder,zh);assert.equal(b.placeholder,hint);
b.placeholder="custom plugin prompt";update();off();
assert.equal(b.placeholder,other.placeholder);assert(disconnected);
fields=[a,other];const stop=enhanceInput(anchor);
assert.equal(a.placeholder,zh);
fields=[other];update();assert.equal(other.placeholder,"custom plugin prompt");
fields=[a];update();assert.equal(a.placeholder,hint);
attached=false;update();assert.equal(a.placeholder,zh);
assert.equal(a.value,"draft not sent");stop();assert(disconnected);
console.log("Web composer: scoped hint, third-party prompt, pane ambiguity, reparent and teardown passed");

let css="",removed=false;
const panel={querySelector:()=>({querySelector:()=>({})})};
const doc={createElement:()=>({remove(){removed=true}}),head:{append(style){css=style.textContent}}};
assert.equal(foldFooter({closest:()=>null,ownerDocument:doc}),undefined);
assert.equal(css,"");
const restore=foldFooter({closest:()=>panel,ownerDocument:doc});
assert.match(css,/wide-shell.*folio-fold-tools.*workspace-pane-main.*folio-composer.*composer-dock-header.*changes-primary-cta/);
assert.doesNotMatch(css,/plugin-|permission|sidebar-footer-bottom-line"\],/);
restore();
assert.equal(removed,true);
assert.doesNotMatch(css,/aria-selected="true"\]\s*\{[^}]*min-width/);
const prefix="workspace-tab-plugin_key_workspace_11_paseo-folio_6_reader_";
function fakeTab(name,caption){
 const attrs={"aria-label":caption},leaf={nodeType:3,nodeValue:caption};
 return {isConnected:true,attrs,leaf,dataset:{testid:prefix+name.length+"_"+name},
  querySelectorAll:()=>[{get textContent(){return leaf.nodeValue},children:[],firstChild:leaf}],
  getAttribute:k=>attrs[k],setAttribute:(k,v)=>attrs[k]=v,removeAttribute:k=>delete attrs[k]};
}
const path="Plan-tracked.docx",reader=fakeTab(path,"Folio reading"),foreign=fakeTab("Other.docx","Folio reading"),custom=fakeTab(path,"Custom");
global.document={querySelectorAll:s=>s.includes("button")?[reader,foreign,custom]:[{}]};
const cleanup=m.exports.readerLabels([path]);
assert.equal(reader.leaf.nodeValue,"tracked · Plan.docx");
assert.equal(reader.attrs["aria-label"],path);
assert.equal(foreign.leaf.nodeValue,"Folio reading");
assert.equal(custom.leaf.nodeValue,"Custom");
cleanup();
assert.equal(reader.leaf.nodeValue,"Folio reading");
assert.equal(reader.attrs["aria-label"],"Folio reading");
assert.equal(reader.attrs.title,undefined);
delete global.document;

const scope={exports:{}};
new Function("module",buildSync({entryPoints:["client/chat-root.ts"],bundle:true,write:false,format:"cjs"}).outputFiles[0].text)(scope);
const {chatRoot}=scope.exports;
const container=(parentElement,inputs,lists)=>({parentElement,querySelectorAll:selector=>({length:selector.includes("message-input")?inputs:lists})});
const pane=container(null,2,2),tab=container(pane,1,1);
const tabAnchor={closest:()=>pane,parentElement:container(tab,1,0)};
assert.equal(chatRoot(tabAnchor),tab);
assert.equal(chatRoot({...tabAnchor,parentElement:pane}),undefined);
assert.equal(chatRoot({...tabAnchor,parentElement:container(pane,2,1)}),undefined);
assert.equal(chatRoot(null),undefined);
