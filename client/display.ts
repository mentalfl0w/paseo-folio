import {useSyncExternalStore} from "react";
// Scoped to this plugin runtime. Never modify Paseo or other plugins' preferences.
type Controller=import("@getpaseo/plugin/client").PluginClientContext["sidebarView"];
let controller:Controller|undefined;
export function bindOffice(value:Controller){controller=value}
function watch(fn:()=>void){return controller?.subscribe(fn)??(()=>{})}
export function useDesk(){
 const simple=useSimple();
 const office=useSyncExternalStore(watch,()=>controller?.isActive("office")??false);
 return simple&&office;
}
let simple=true;
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){
  listeners.add(fn);
  return ()=>{listeners.delete(fn);};
}
export function useSimple(){return useSyncExternalStore(subscribe,()=>simple);}
export function changeDisplay(next:boolean){
  if(simple===next)return;
  simple=next;
  listeners.forEach(notify=>notify());
}

export { subscribe as subscribeDisplay };
export const isSimple=()=>simple;
