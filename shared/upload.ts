import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";

export const chunkSize=1024*1024;
export const fileLimit=25*1024*1024;
const stored=z.object({
 type:z.literal("uploaded_file"),id:z.string(),path:z.string(),fileName:z.string(),
 mimeType:z.string(),size:z.number(),role:z.literal("image").optional(),
});
export type Stored=z.infer<typeof stored>;
export const uploadRpc=defineRpc({
 name:"folio.upload",
 input:z.instanceof(Uint8Array),
 output:z.object({id:z.string(),file:stored.optional()}),
});

// A single binary Paseo RPC frame per chunk. The header never carries a host path.
export async function frame(file:File,offset:number,id?:string){
 const header=new TextEncoder().encode(JSON.stringify({name:file.name,mime:file.type,size:file.size,offset,id})+"\n");
 const bytes=new Uint8Array(await file.slice(offset,offset+chunkSize).arrayBuffer());
 const data=new Uint8Array(header.length+bytes.length);
 data.set(header);data.set(bytes,header.length);
 return data;
}
