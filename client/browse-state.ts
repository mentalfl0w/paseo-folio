// Single short-lived return point. Never persist document contents, excerpts or drafts.
type Visit = {host:string;workspace:string;directory:string;query:string;paths:string[]} &
  ({page:7;positions?:Record<string,number>}|{page:5;history:boolean;byName:boolean});
let last:{visit:Visit;until:number}|undefined;
export function remember(visit:Visit){
  last={visit,until:Date.now()+10*60*1000};
}
export function returning(host:string){
  if(last && Date.now()>=last.until)last=undefined;
  return last?.visit.host===host?last.visit:undefined;
}
export function forget(host:string){
  if(last?.visit.host===host)last=undefined;
}
export function markdown(path:string){return /\.(md|markdown|mdown|mkd)$/i.test(path)}
export function location(path:string,hit:string,source=false){
  const line=/^第 (\d+) 行$/.exec(hit);
  return line&&(!markdown(path)||source)?{path,lineStart:Number(line[1])}:{path};
}
