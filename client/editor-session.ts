// Deliberate, bounded, client-session-only checkpoints. No browser storage.
export type Checkpoint={sha256:string;data:string;name:string};
export class Checkpoints {
 private entries=new Map<string,Checkpoint>();
 constructor(private maxEntries=4,private maxEncoded=20*1024*1024){}
 get(key:string){return this.entries.get(key);}
 remove(key:string){this.entries.delete(key);}
 put(key:string,value:Checkpoint){
  if(!this.entries.has(key)&&this.entries.size>=this.maxEntries)return false;
  let total=value.data.length;
  for(const [k,d] of this.entries)if(k!==key)total+=d.data.length;
  if(total>this.maxEncoded)return false;
  this.entries.set(key,value);return true;
 }
}
export const checkpoints=new Checkpoints();
export function checkpointKey(host:string,workspace:string,path:string){return JSON.stringify([host,workspace,path]);}
