import {z} from "zod";
export const endpoint=z.object({
 name:z.string().trim().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/),
 url:z.string().trim().max(1024).refine(s=>{
  try{
   const u=new URL(s);
   return !/[?#\\\s]/.test(s)&&!u.username&&!u.password&&
    (u.protocol==="https:"||u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname));
  }catch{return false}
 })
});
export type Endpoint=z.infer<typeof endpoint>;
export const endpointKey=(name:string)=>"folio.mcp.v1."+name.toLowerCase();
export function endpoints(meta:Readonly<Record<string,unknown>>){
 return Object.entries(meta).flatMap(([k,v])=>{
  if(!k.startsWith("folio.mcp.v1."))return [];
  const r=endpoint.safeParse(v);
  return r.success&&k===endpointKey(r.data.name)?[r.data]:[];
 });
}
export function connectionConfig(items:Endpoint[]){
 return items.length?{mcpServers:Object.fromEntries(items.map(({name,url})=>["folio_"+name.toLowerCase(),{type:"http" as const,url}]))}:{};
}
