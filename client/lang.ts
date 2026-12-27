import type {PluginClientContext} from "@getpaseo/plugin/client";
let source:PluginClientContext["i18n"]|undefined;
export function bindLanguage(client:PluginClientContext){source=client.i18n}
export function english(){
 const locale=source?.locale??(typeof window!=="undefined"&&typeof navigator!=="undefined"?navigator.language:"zh");
 return !!locale&&!/^zh\b/i.test(locale);
}
export function tr(zh:string,en:string){return english()?en:zh}
// Translate generated location tokens, never the quoted text or the navigation key.
export function place(value:string,en=english()){
 if(!en)return value;
 const types:Record<string,string>={"行":"Line","页":"Page","段":"Paragraph","张":"Slide"};
 return value.replace(/^正文 (\d+)( · 标题)?$/u,(_,n,h)=>"Paragraph "+n+(h?" · Heading":""))
   .replace(/^第 (\d+) (行|页|段|张)$/u,(_,n,k)=>types[k]+" "+n)
   .replace(/^幻灯片 (\d+)$/u,"Slide $1")
   .replace(/^文件名$/u,"File name").replace(/^工作表$/u,"Sheet");
}
export function sampleLabel(sample:string){
 const cut=sample.indexOf("　");
 return cut<0?sample:place(sample.slice(0,cut))+sample.slice(cut);
}
