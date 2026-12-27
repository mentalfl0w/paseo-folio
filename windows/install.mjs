// Windows and local CLI installer. All plugin registration stays with Paseo.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {randomUUID} from "node:crypto";
const id="paseo-folio", base=path.dirname(fileURLToPath(import.meta.url));
const source=path.resolve(base,"..");
const zh=Intl.DateTimeFormat().resolvedOptions().locale.startsWith("zh");
const say=(cn,en)=>zh?cn:en;
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const exists=p=>fs.existsSync(p);
const bad=(cn,en)=>{throw Error(say(cn,en))};
function cli(cwd,...args){
 // Only fixed command tokens reach cmd.exe. User paths are passed through cwd.
 const argv=["plugin",...args,"--json"];
 const win=process.platform==="win32";
 const r=spawnSync(win?"cmd.exe":"paseo",win?["/d","/c","paseo",...argv]:argv,
  {cwd,encoding:"utf8",timeout:100000,windowsHide:true,maxBuffer:4*1024*1024});
 if(r.error||r.status!==0)throw Error((r.error?.message||r.stderr||"Paseo CLI unavailable").slice(-400));
 return JSON.parse(r.stdout);
}
function installed(dir){return cli(dir,"ls").find(x=>x.id===id)}
function check(dir){
 if(fs.lstatSync(dir).isSymbolicLink()||read(path.join(dir,"paseo-plugin.json")).id!==id)throw Error("Invalid Folio directory");
 for(const p of ["index.client.tsx","index.server.ts","package.json"])if(!fs.statSync(path.join(dir,p)).isFile())throw Error(p);
}
function main(){
 const [major,minor]=process.versions.node.split(".").map(Number);
 if(major<22||(major===22&&minor<16))bad("请先安装 Node.js 22.16.0 或更高版本。","Install Node.js 22.16.0 or later.");
 const action=process.argv[2]||"install";
 if(!["install","rollback","status"].includes(action))throw Error("install | rollback | status");
 const root=process.platform==="win32"?process.env.LOCALAPPDATA:process.env.XDG_DATA_HOME;
 if(!root||!path.isAbsolute(root))throw Error("Local app data unavailable");
 const dir=path.join(root,"PaseoFolio"),active=path.join(dir,"current"),backup=path.join(dir,"previous");
 fs.mkdirSync(dir,{recursive:true});
 if(fs.lstatSync(dir).isSymbolicLink())throw Error("Unexpected link");
 const lock=path.join(dir,"update.lock");
 const release=folder=>{
  try{return read(path.join(folder,"folio-release.json")).release??"—"}catch{return exists(folder)?say("旧版","Legacy"):"—"}
 };
 if(action==="status"){
  const prev=installed(dir);
  console.log(prev?.status??say("未安装","Not installed"),prev?.path??"");
  console.log(say("托管目录 · 当前 / 备份","Managed · current / previous"),release(active),"/",release(backup));
  if(exists(lock))console.warn(say("检测到安装锁，请检查安装进程。","Update lock found. Check for a running installer."),lock);
  for(const f of fs.readdirSync(dir))if(/^(saved|staging)-/.test(f))console.warn(say("待检查的目录","Inspect folder"),f);
  return
 }
 try{fs.writeFileSync(lock,String(process.pid),{flag:"wx"})}
 catch(e){if(e.code!=="EEXIST")throw e;bad("正在更新或上次更新中断。请先运行 Check-Folio。","Update active or interrupted. Run Check-Folio first.")}
 try{
 const prev=installed(dir);

 if(prev&&path.relative(active,prev.path||"")!=="")bad("已存在其他来源的 Folio，未修改。请按原途径更新。","Folio is already managed elsewhere. Update it there.");
 if(prev&&!prev.enabled)bad("Folio 已停用。请先在 Paseo 中确认启用。","Enable Folio in Paseo before updating.");
 const had=exists(active);
 if(had)check(active);
 if(prev&&!had)bad("当前目录丢失，请先检查 saved 目录。","Current folder missing. Inspect saved folders first.");
 if(action==="rollback"&&(!prev||!had||!exists(backup)))bad("没有可恢复版本。","No previous release available.");
 const stage=path.join(dir,"staging-"+randomUUID()),old=path.join(dir,"saved-"+randomUUID());
 if(action==="install"){
  check(source);
  fs.mkdirSync(stage);
  for(const file of ["paseo-plugin.json","package.json","index.server.ts","index.client.tsx","client","server","shared","brand","notices","README.md","README.zh-CN.md","THIRD_PARTY_NOTICES.md","LICENSE"]){
   fs.cpSync(path.join(source,file),path.join(stage,file),{recursive:true,filter:p=>{
    if(fs.lstatSync(p).isSymbolicLink())throw Error("Unexpected link in release");
    return true;
   }});
  }
  fs.writeFileSync(path.join(stage,"folio-release.json"),JSON.stringify({release:read(path.join(stage,"package.json")).version}));
 }else{check(backup);fs.renameSync(backup,stage)}
 check(stage);
 let moved=false,swapped=false;
 try{
  if(had){fs.renameSync(active,old);moved=true}
  fs.renameSync(stage,active);swapped=true;
  if(prev)cli(dir,"reload",id);else cli(dir,"install","./current");
  const now=installed(dir);
  if(now?.status!=="running"||path.relative(active,now.path)!=="")throw Error("Folio not running");
 }catch(err){
  if(swapped)fs.renameSync(active,stage);
  if(moved)fs.renameSync(old,active);
  if(action==="rollback")fs.renameSync(stage,backup);
  if(prev&&moved)cli(dir,"reload",id);
  else if(!prev){
   const entry=installed(dir);
   if(entry?.path&&path.relative(active,entry.path)==="")cli(dir,"remove",id);
  }
  throw err;
 }
 if(moved){
  if(exists(backup))fs.renameSync(backup,path.join(dir,"archive-"+randomUUID()));
  fs.renameSync(old,backup);
 }
 console.log(say("Folio 已运行，请重新打开 Paseo 并确认插件信任提示。","Folio is running. Reopen Paseo and review its plugin trust prompt."),active,release(active));
 }finally{fs.unlinkSync(lock)}
}
try{main()}catch(e){console.error(say("操作失败，请检查本机 Paseo CLI、主机状态与目录权限。","Check local Paseo CLI, daemon and folder permissions."),e.message);process.exitCode=1}
