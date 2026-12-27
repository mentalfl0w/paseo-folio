import {useState,useEffect} from "react";
import {useRpc} from "@getpaseo/plugin/client";
import {catalogRpc,type Listing} from "../shared/catalog";
export function useCatalog(workspace:string,directory?:string|null){
 const load=useRpc(catalogRpc);
 const [rev,refresh]=useState(0),[data,set]=useState<Listing|null>();
 useEffect(()=>{
  let live=true;
  set(undefined);
  if(directory)load({workspace}).then(x=>{if(live)set(x)}).catch(()=>{if(live)set(null)});
  return ()=>{live=false};
 },[workspace,directory,rev]);
 return {data,reload:()=>refresh(r=>r+1)};
}
