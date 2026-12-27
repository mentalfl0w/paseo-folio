import {createHash,randomUUID} from "node:crypto";
import {lstat,realpath,readFile,mkdir,writeFile,rename} from "node:fs/promises";
import {join} from "node:path";
import {officePath} from "../shared/reply-files";

type Index=Map<string,string>;
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
const locks=new Map<string,Promise<unknown>>();

// Never follow a symlink, hash file contents or search outside the listed root.
export async function identity(base:string,path:string){
  if(officePath(path)!==path)return;
  const file=join(base,path);
  try{
    if(await realpath(file)!==file)return;
    const s=await lstat(file,{bigint:true});
    if(!s.isFile()||s.nlink!==1n||!s.ino||s.birthtimeNs<=0n)return;
    return digest([s.dev,s.ino,s.birthtimeNs].join("/"));
  }catch{return}
}
export async function locations(home:string,workspace:string,directory:string,paths:string[]){
  const base=await realpath(directory);
  const dir=join(home,"folio-locations-v1"),file=join(dir,digest(JSON.stringify([workspace,base]))+".json");
  const work=(locks.get(file)??Promise.resolve()).catch(()=>{}).then(async()=>{
    const history:Index=new Map();
    let prior="";
    try{
      prior=await readFile(file,"utf8");
      for(const [p,id] of JSON.parse(prior))
        if(typeof p==="string"&&officePath(p)===p&&typeof id==="string"&&/^[a-f0-9]{64}$/.test(id))history.set(p,id);
    }catch{}
    const ids:Index=new Map(),now=new Set(paths);
    for(let i=0;i<paths.length;i+=16){
      const batch=paths.slice(i,i+16);
      const keys=await Promise.all(batch.map(p=>identity(base,p)));
      keys.forEach((id,j)=>{if(id)ids.set(batch[j],id)});
    }
    const byId=new Map<string,string>();
    for(const [p,id] of ids)byId.set(id,byId.has(id)?"":p);
    const moves:Record<string,string>={};
    for(const [p,id] of history){
      const to=byId.get(id);
      if(to&&!now.has(p)&&to!==p)moves[p]=to;
    }
    for(const [p,id] of ids){
      history.delete(p);history.set(p,id);
    }
    const json=JSON.stringify([...history].slice(-3000));
    if(json!==prior){
      await mkdir(dir,{recursive:true,mode:0o700});
      const tmp=file+"."+randomUUID();
      await writeFile(tmp,json,{mode:0o600});await rename(tmp,file);
    }
    return {moves,ids:Object.fromEntries(ids)};
  });
  locks.set(file,work);
  try{return await work}finally{if(locks.get(file)===work)locks.delete(file)}
}
