import {defineRpc} from "@getpaseo/plugin";
import {z} from "zod";
import {readablePath} from "./work-read";
import {change} from "./version-diff";
const sha=z.string().regex(/^[0-9a-f]{64}$/);
const snapshot=z.object({path:readablePath,id:z.string().min(1).max(100),version:sha});
export const receipt=z.object({
  baseline:snapshot,
  decision:z.enum(["pending","approved","revise"]),
  version:sha,at:z.number().finite()
});
export type Receipt=z.infer<typeof receipt>;
const request=z.object({
 workspace:z.string().min(1).max(256),path:readablePath,
 op:z.enum(["check","preview","collect","approve","revise"]),
 expected:sha.optional(),baseline:snapshot.optional()
});
const response=z.object({
 status:z.enum(["ready","missing","blocked","large","invalid","stale","busy"]),
 version:sha.optional(),stamp:z.string().optional(),size:z.number().optional(),
 receipt:receipt.optional(),changes:z.array(change).optional(),partial:z.boolean().optional(),
 expired:z.boolean().optional(),sample:z.array(z.string()).optional()
});
export type ReviewRequest=z.infer<typeof request>;
export type Report=z.infer<typeof response>;
export const reviewRpc=defineRpc({name:"folio.review",input:request,output:response});
export function reviewLabel(file?:Report,record?:Receipt){
 if(!file)return "待核对";
 if(file.status!=="ready")return ({missing:"文件未找到",blocked:"不可访问",large:"超过 5 MiB",invalid:"无法解析文件",stale:"文件已变化，请重新核对",busy:"暂时无法核对"})[file.status];
 if(!record)return "未建立对比版本";
 if(file.version!==record.version)return "内容已变更 · 待复核";
 return record.decision==="approved"?"已确认此版本":record.decision==="revise"?"需修改":"待审阅";
}
// Adapted from changedDuringTurn (MIT, notices/document-review). In a persistent review
// queue an external edit can happen outside any agent turn.
export function changedFiles(after:readonly {path:string;revision:string;changedMs:number}[],baseline:ReadonlyMap<string,string>){
 return after.filter(file=>baseline.get(file.path)!==file.revision)
  .sort((a,b)=>b.changedMs-a.changedMs||a.path.localeCompare(b.path));
}
