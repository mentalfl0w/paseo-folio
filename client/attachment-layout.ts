// Both native composer pills and Folio cards use the host's type scale.
export const cardWidth=(ui:number)=>Math.max(226,Math.round(ui*15));
export const fileKind=(name:string)=>name.match(/\.([a-z0-9]{1,8})$/i)?.[1].toUpperCase();
export const formatSize=(n:number)=>n>=1048576?(n/1048576).toFixed(1)+" MB":Math.ceil(n/1024)+" KB";
export const groupFiles=(count:number,compact=false)=>count>(compact?2:4);
