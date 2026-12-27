// Synchronous matching in the isolated reader and extraction worker. Not an integrity check.
export function signature(raw:string){
 const text=raw.replace(/\s+/g," ").trim();
 let a=2166136261,b=5381;
 for(let i=0;i<text.length;i++){
  a=Math.imul(a^text.charCodeAt(i),16777619);
  b=Math.imul(b,33)^text.charCodeAt(i);
 }
 return [text.length,a>>>0,b>>>0].join("-");
}
