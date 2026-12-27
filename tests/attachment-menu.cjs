const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const m={exports:{}},observers=[];
class Observer{
 constructor(run){this.run=run;observers.push(this)}
 observe(el){this.el=el}
 disconnect(){this.el=null}
}
const code=buildSync({entryPoints:["client/attachment-menu.ts"],bundle:true,platform:"node",format:"cjs",write:false}).outputFiles[0].text;
new Function("module","MutationObserver",code)(m,Observer);
const {attachMenu}=m.exports;
let expanded=false,frame,markers=[],selected,merged;
const button={hasAttribute:()=>true,getAttribute:()=>String(expanded),clientHeight:32,
 click(){expanded=!expanded}};
const win={setTimeout,clearTimeout,requestAnimationFrame:fn=>{frame=fn;return 1},cancelAnimationFrame:()=>frame=null};
function element(){
 return {dataset:{},style:{},children:[],setAttribute(){},
 append(child){this.children.push(child);if(typeof child==="object")child.isConnected=true},
 remove(){this.isConnected=false}};
}
const doc={defaultView:win,body:{},createElement:element,querySelectorAll:q=>q.includes("excerpt")?markers:[button]};
const pane={querySelectorAll:()=>[button],contains:()=>true,querySelector:()=>button};
const anchor={parentElement:pane,closest:()=>pane,ownerDocument:doc,querySelector:()=>null};
const list={...element(),closest:()=>true,querySelector:()=>null};
const native=element();list.append(native);
const setup=files=>attachMenu(anchor,{colors:{}},files,id=>selected=id,value=>merged=value);
const cleanup=setup(true);
const change=()=>observers.find(o=>o.el===button).run();
assert.equal(merged,true);
expanded=true;change();
const marker={parentElement:list};
for(markers of [[],[marker,marker]]){
 observers.find(o=>o.el===doc.body).run();
 assert.deepEqual(list.children,[native]);
}
markers=[marker];observers.find(o=>o.el===doc.body).run();
const group=list.children[1];
assert.equal(group.children.length,5);
group.children[1].onclick();
assert.equal(selected,undefined);
change();frame();
assert.equal(selected,"file");
assert.equal(group.isConnected,false);
assert.equal(native.isConnected,true);
cleanup();
const off=setup(false);
expanded=true;change();
assert.equal(list.children.at(-1).children.length,4);
off();
assert.equal(list.children.at(-1).isConnected,false);
assert.ok(observers.every(o=>!o.el));
console.log("PASS scoped attachment shortcuts, delayed opening, ambiguity, fallback and cleanup");
