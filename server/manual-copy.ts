import {manualCopy,manualCopyKey} from "../shared/manual-copy";
type Receipt={path:string;size:number;sha256:string};
// The write is already complete. A metadata failure must never be reported as a failed file write.
export async function collectManualCopy(result:Receipt,input:{source:string;sha256:string},mode:"free"|"review"|"values",store:(metadata:Record<string,unknown>)=>Promise<unknown>){
 try{
  const record=manualCopy.parse({...result,source:input.source,sourceSha256:input.sha256,at:Date.now(),mode});
  await store({[manualCopyKey(record.path)]:record});return {...result,collected:true};
 }catch{return {...result,collected:false};}
}
