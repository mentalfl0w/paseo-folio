import {tr} from "./lang";
import {mergeLimit,supported} from "../shared/merge";
import type {Change} from "../shared/version-diff";
export function bulkBlock(path:string,changes:Change[]){
 if(changes.length>60)return tr("比较不完整","Incomplete comparison");
 if(changes.length>mergeLimit(path))return tr("一次最多接受 12 处，请逐项选择。","Select up to 12 edits at a time.");
 if(changes.some(c=>!supported(path,c)))return tr("含公式或结构变化，请逐项确认。","Review formula and structural changes individually.");
 return "";
}
export function bulkChoices(path:string,changes:Change[],accept:boolean){
 if(accept&&bulkBlock(path,changes))throw Error(tr("无法全部接受","Cannot accept all"));
 return changes.map(()=>accept);
}
