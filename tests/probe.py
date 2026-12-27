from openpyxl import Workbook,load_workbook
from playwright.sync_api import sync_playwright
import base64,io
w=Workbook();s=w.active;s.title='汇总';s.append(['测试',12,23,'=B1+C1']);s.merge_cells('A2:C2');s['A1'].style='Title';w.create_sheet('明细');w.save('in.xlsx')
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox']);p=b.new_page();p.add_script_tag(path='x.js')
 data=p.evaluate("""async b=>{let w=await X.openXlsxWorkbook(Uint8Array.from(atob(b),c=>c.charCodeAt(0)));let sheets=[];for(let s of w.sheets){let rows=X.sheetGridRows(await w.readSheet(s),{formulas:true});sheets.push({name:s.name,rows:rows.map(r=>r.map(x=>X.cellInputFromText(x)))})}return btoa(String.fromCharCode(...(await X.writeXlsxWorkbook(sheets)).bytes))}""",base64.b64encode(open('in.xlsx','rb').read()).decode())
 v=load_workbook(io.BytesIO(base64.b64decode(data)));print(v.sheetnames,list(v.active.values),v.active.merged_cells,v.active['A1'].style)
