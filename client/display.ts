import {useSyncExternalStore} from "react";
// Scoped to this plugin runtime. Never modify Paseo or other plugins' preferences.
type Controller=import("@getpaseo/plugin/client").PluginClientContext["sidebarView"];
let controller:Controller|undefined;
export function bindOffice(value:Controller){controller=value}
function watch(fn:()=>void){return controller?.subscribe(fn)??(()=>{})}
export function useDesk(){
 return useSyncExternalStore(watch,()=>controller?.isActive("office")??false);
}
