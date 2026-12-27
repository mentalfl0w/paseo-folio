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
 import io,docx,openpyxl,pptx
 p.add_script_tag(content=subprocess.check_output(['node_modules/.bin/esbuild','client/protection.ts','--bundle','--global-name=G']).decode())
 def fixture(ext,s):
  buffer=io.BytesIO()
  if ext=='docx':
   f=docx.Document();f.add_paragraph(s);f.save(buffer)
  elif ext=='xlsx':
   f=openpyxl.Workbook();f.active['B2']=s;f.save(buffer)
  elif ext=='pptx':
   f=pptx.Presentation();f.slides.add_slide(f.slide_layouts[0]).shapes.title.text=s;f.save(buffer)
  else: buffer.write(s.encode())
  return base64.b64encode(buffer.getvalue()).decode()
 for ext in ['txt','csv','md','docx','xlsx','pptx']:
  print(p.evaluate("""async ([ext,a,b])=>{
  const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
  let bytes=decode(a);
  const file={readBytes:async()=>bytes,writeBytes:async v=>{bytes=v},size:bytes.length};
  if((await G.checkpoint(ext,file)).length)throw Error("unexpected");
  await G.checkpoint(ext,file,true);
  bytes=decode(b);
  const list=await G.checkpoint(ext,file);
  if(list.length!==2||!V.same(list[1].after,decode(a)))throw Error("before");
  if((await G.checkpoint(ext,file)).length!==2)throw Error("duplicates");
  const diff=await G.changes(list[1].after,bytes,ext);
  if(!diff.old.includes("初稿")||!diff.next.includes("定稿"))throw Error("diff");
  await V.commit(ext,file,{before:bytes,after:list[1].after,time:Date.now(),old:"",next:""});
  if(!V.same(bytes,decode(a)))throw Error("restore");
  return ext+" passed";
  }""",[ext,fixture(ext,'初稿'),fixture(ext,'定稿')]))
