import {receipt} from "./review";
import {officePath} from "./reply-files";
export const deliveryKey=(path:string)=>"folio.delivery."+encodeURIComponent(path);
export function deliveries(metadata:Readonly<Record<string,unknown>>){
 return Object.entries(metadata).flatMap(([field,value])=>{
  if(!field.startsWith("folio.delivery.")||!value||typeof value!=="object")return [];
  const {path,stamp,at}=value as Record<string,unknown>;
  if(typeof path!=="string"||officePath(path)!==path||typeof stamp!=="string"||!stamp||typeof at!=="number"||!Number.isFinite(at))return [];
  const review=receipt.safeParse((value as Record<string,unknown>).review).data;
  try{return deliveryKey(path)===field?[{path,stamp,at,...(review?{review}:{})}]:[]}catch{return []}
 }).sort((a,b)=>b.at-a.at);
}
