export function citations(text:string,paths:string[]){
 const found:{start:number;label:string;path:string;locations:string[]}[]=[];
 for(const path of new Set(paths)){
  if(!path)continue;
  for(let start=text.indexOf(path);start>=0;start=text.indexOf(path,start+path.length)){
   const tail=text.slice(start+path.length);
   const sheet=/\.xlsx$/i.test(path);
   if(!sheet&&!/\.(csv|md|txt)$/i.test(path))continue;
   const m=sheet?/^\s*(?:的)?([^!\n·]{1,31}?)\s*(?:!|·|\s)\s*([A-Z]{1,3})([1-9]\d{0,6})(?:\s*[:–—至-]\s*\2([1-9]\d{0,6}))?(?![\dA-Za-z:–—-])/.exec(tail):
    /^\s*第\s*()()([1-9]\d{0,6})(?:\s*[–—至-]\s*([1-9]\d{0,6}))?\s*行/.exec(tail);
   if(!m)continue;
   const first=Number(m[3]),last=Number(m[4]||first);
   if(last<first||last-first>=40)continue;
   const locations=Array.from({length:last-first+1},(_,i)=>sheet?m[1].trim()+" · "+m[2]+(first+i):"第 "+(first+i)+" 行");
   found.push({start,label:path+m[0],path,locations});
  }
 }
 return found.sort((a,b)=>a.start-b.start||b.label.length-a.label.length);
}
