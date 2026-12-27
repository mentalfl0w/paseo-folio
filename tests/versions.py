"""Run from plugin root with Playwright and Chromium installed."""
import subprocess,os,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
bundle=subprocess.check_output(['node_modules/.bin/esbuild','client/versions.ts','--bundle','--global-name=V'])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
 p=b.new_page()
 p.on("pageerror",lambda e: print(e))
 p.route("**/*",lambda r:r.fulfill(body="<html/>",content_type="text/html"))
 p.goto("https://test.invalid")
 p.add_script_tag(content=bundle.decode())
 print(p.evaluate("""async data=>{
 const original=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 let bytes=original;
 const file={readBytes:async()=>bytes,writeBytes:async b=>{bytes=b}};
 const edit=async (a,z)=>V.commit("k",file,await V.compare(bytes,await V.replace(bytes,a,z)));
 await edit("北窗","南窗");await edit("南窗","东窗");
 let rows=await V.localVersions.read("k");
 if(rows.length!==2||!rows[0].next.includes("东窗"))throw Error("history");
 const last=bytes;
 await V.commit("k",file,await V.compare(bytes,rows[1].before));
 if(!V.same(original,bytes))throw Error("restore");
 rows=await V.localVersions.read("k");
 if(!V.same(last,rows[0].before))throw Error("undo");
 const attempt=await V.compare(last,original);
 await V.commit("k",file,attempt).then(()=>{throw Error("conflict")},()=>{});
 for(let i=0;i<10;i++)await edit(i%2?"西窗":"北窗",i%2?"北窗":"西窗");
 if((await V.localVersions.read("k")).length!==10)throw Error("limit");
 const snapshot=await V.compare(bytes,last);
 await V.commit("fail",{...file,writeBytes:async()=>{throw Error("disk")}},snapshot).then(()=>{throw Error("failed write accepted")},()=>{});
 const failed=await V.localVersions.read("fail");
 if(!failed[0]?.pending||!V.same(failed[0].before,bytes))throw Error("pending");
 await V.commit("fail",file,snapshot);
 if((await V.localVersions.read("fail")).length!==1)throw Error("retry");
 if((await V.localVersions.read("other")).length)throw Error("isolation");
 return "DOCX history, restore, undo backup, conflict and retention passed";
 }""",base64.b64encode(Path('tests/fixtures/版本验收.docx').read_bytes()).decode()))
