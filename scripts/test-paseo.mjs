// Run with a disposable Paseo installation and a fresh browser profile.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, writeFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";

const tools = resolve(process.argv[2]);
const { chromium } = createRequire(join(tools, "package.json"))("playwright");
const web = join(tools, "node_modules/@getpaseo/server/dist/server/web-ui");
await stat(join(web, "index.html"));
const root = await mkdtemp(join(tmpdir(), "folio-web-"));
const demo = join(root, "Demo");
await mkdir(demo);
const sample=join(demo,"Notes.md");
await writeFile(sample,"# Delivery\n\nPlease confirm the schedule.\n\nNotify the team.\n");
const origin = "https://app.paseo.sh";
const providers = Object.fromEntries(["claude","codex","copilot","opencode","pi","omp"].map(id=>[id,{enabled:false}]));
await writeFile(join(root,"config.json"),JSON.stringify({
  version:1,
  daemon:{listen:"127.0.0.1:6767",cors:{allowedOrigins:[origin]},relay:{enabled:false},usage:{enabled:false}},
  app:{baseUrl:origin}, agents:{providers}, pluginsEnabled:true,
  plugins:{"paseo-folio":{source:"directory",path:process.cwd(),enabled:true}},
  features:{dictation:{enabled:false},voiceMode:{enabled:false}}
}));
const host = spawn(join(tools,"node_modules/.bin/paseo"),["daemon","run"],{
  env:{...process.env,HOME:root,PASEO_HOME:root,XDG_CONFIG_HOME:join(root,"config"),XDG_DATA_HOME:join(root,"data")},
  stdio:["ignore","pipe","inherit"]
});
const lines = createInterface({input:host.stdout});
const ready = new Promise(resolve=>lines.on("line",line=>{
  if(line.includes("Listening on 127.0.0.1:6767")) resolve();
}));
let browser, page;
try {
  const timer = new AbortController();
  try {
    await Promise.race([ready,once(host,"exit").then(()=>{throw Error("Host exited")}),
      delay(90000,null,{signal:timer.signal}).then(()=>{throw Error("Host timed out")})]);
  } finally { timer.abort(); }
  browser = await chromium.launch({channel:"chrome"});
  const context = await browser.newContext({locale:"zh-CN",viewport:{width:1400,height:900}});
  await context.grantPermissions(["local-network-access"],{origin});
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror",error=>console.error(error.message));
  await page.route(origin+"/**",async route=>{
    const file = join(web,new URL(route.request().url()).pathname);
    const asset = (await stat(file).catch(()=>null))?.isFile();
    await route.fulfill({path:asset?file:join(web,"index.html")});
  });
  await page.goto(origin,{waitUntil:"domcontentloaded"});
  const text = value=>page.getByText(value,{exact:true}).last();
  const label = value=>page.getByLabel(value,{exact:true}).last();
  // The host may show its onboarding and plugin trust overlays in either order.
  for(let i=0;i<40&&!await label("办公模式").isVisible();i++){
    for(const name of ["允许","跳过设置"]){
      if(await text(name).isVisible())await text(name).click({timeout:750}).catch(()=>{});
    }
    await delay(250);
  }
  await label("办公模式").click();
  await text("先看文件").click();
  await label("文件夹路径").fill(demo);
  await label("打开并开始").click();
  const prompt = label("办公任务");
  await prompt.fill("草稿 Draft");
  for (const mode of ["完整模式","简洁模式"]) assert.equal(await label(mode).count(),0);
  for (const action of ["更多工具","收起工具","只看收藏","显示全部"]) {
    await label(action).click();
    assert.equal(await prompt.inputValue(),"草稿 Draft");
    await text("今天想做什么？").waitFor();
  }
  console.log("Verified draft, native tools and folder filters in the unified sidebar");
  await label("添加附件").click();
  const [picker]=await Promise.all([page.waitForEvent("filechooser"),text("上传文件或图片").click()]);
  await picker.setFiles([{name:"Local.txt",mimeType:"text/plain",buffer:Buffer.from("local draft")}]);
  await label("预览 Local.txt").click();
  await text("local draft").waitFor();
  await page.keyboard.press("Escape");
  await label("移除 Local.txt").click();
  const zone=page.getByTestId("folio-drop-zone").last();
  const transfer=await page.evaluateHandle(()=>{
    const data=new DataTransfer();
    for(let i=0;i<5;i++)data.items.add(new File(["Attachment "+i],"file"+i+".txt",{type:"text/plain"}));
    return data;
  });
  for(const type of ["dragenter","dragover","drop"])await zone.dispatchEvent(type,{dataTransfer:transfer});
  await transfer.dispose();
  await text("5 个附件").click();
  await label("预览 file0.txt").click();
  await text("Attachment 0").waitFor();
  await label("下一个附件").click();
  await text("Attachment 1").waitFor();
  await page.keyboard.press("Escape");
  for(let i=0;i<5;i++)await label("移除 file"+i+".txt").click();
  console.log("Verified drag, grouped previews, keyboard dismissal and removal before sending");
  assert.equal(await prompt.inputValue(),"草稿 Draft");
  await assert.rejects(stat(join(root,"uploads")),e=>e.code==="ENOENT");
  await label("添加附件").click();
  await text("办公模板").click();
  await text("起草文稿").click();
  await label("填写要求").fill("保留原稿");
  await text("放入输入框").click();
  assert.match(await prompt.inputValue(),/^草稿 Draft[\s\S]+保留原稿/);
  await prompt.fill("草稿 Draft");
  await label("添加附件").click();
  await text("引用文件").click();
  await text("＋ Notes.md").click();
  await text("完成选择").click();
  await label("预览 Notes.md").click();
  const paragraph = page.getByTestId("folio-block-1");
  // Wait for the rendered text and let Playwright check layout stability
  // before selecting the paragraph. Its container also spans empty space.
  const sentence=paragraph.getByText("Please confirm the schedule.",{exact:true});
  for(let i=0;i<3;i++){
    await sentence.hover({position:{x:3,y:10}});
    const box=await sentence.boundingBox();
    assert(box);
    await page.mouse.down();
    await page.mouse.move(box.x+Math.min(180,box.width-2),box.y+10,{steps:16});
    await page.mouse.up();
    if(await label("引用追问").isVisible()&&await page.evaluate(()=>window.getSelection()?.toString().includes("confirm")))break;
  }
  assert.match(await page.evaluate(()=>window.getSelection()?.toString()||""),/confirm/);
  await label("引用追问").click();
  await text("全部成果 →").click();
  await text("首页").click();
  assert.equal(await prompt.inputValue(),"草稿 Draft");
  await label("移除 Notes.md").click();
  assert.equal(await label("预览 Notes.md").count(),0);
  await text("＋ 新建任务").click();
  await label("任务名称").fill("Delivery");
  await label("步骤").fill("Confirm date");
  await text("添加步骤").click();
  await text("保存任务").click();
  await label("Delivery").waitFor();
  await label("Demo · 任务").click();
  await text("待审阅与对话提醒").waitFor();
  await label("Delivery").waitFor();
  await label("Delivery").click();
  await text("编辑任务").waitFor();
  assert.equal(await text("任务详情").isVisible(),false);
  assert.equal(await text("首页").isVisible(),false);
  await text("任务列表").click();
  await label("Delivery").click();
  await label("Confirm date").click();
  await text("保存任务").click();
  await text("完成任务").waitFor();
  await label("Demo · 对话").click();
  await text("这个工作区还没有对话。").waitFor();
  await label("Demo · 文件").click();
  await label("打开资料 Notes.md").waitFor();
  await text("Demo/").waitFor();
  await label("选择资料 Notes.md").click();
  await text("交给助手 (1)").waitFor();
  await text("清空选择").click();
  await text("成果").click();
  assert.equal(await text("工作文件夹").isVisible(),false);
  await text("收录文件").click();
  await label("收录 Notes.md").click();
  await text("已收录，可与此版本对比。").waitFor();
  await writeFile(sample,"# Delivery\n\nUpdated schedule.\n\nNotify the team.\n");
  await label("审阅 Notes.md").click();
  await text("修改后").waitFor();
  await text("Notify the team.").waitFor();
  assert.equal(await text("第 3 行 · 修改").count(),0);
  await page.getByText(/Updated schedule/).last().waitFor();
  assert.equal(await label("移出 Notes.md").isVisible(),false);
  await label("更多操作 Notes.md").click();
  await label("移出 Notes.md").click();
  await text("取消").click();
  await text("确认此版本").click();
  await text("已确认当前版本，原文件未改动。").waitFor();
  await label("打开文件 Notes.md").waitFor();
  assert.equal(await label("审阅 Notes.md").isVisible(),false);
  await label("更多操作 Notes.md").click();
  await label("审阅 Notes.md").click();
  await text("收起对比").waitFor();
  await text("首页").click();
  await label("打开最近文件 Notes.md").waitFor();
  const other=join(root,"Other");
  await mkdir(other);
  await label("添加工作文件夹").click();
  await label("文件夹路径").fill(other);
  await label("打开并开始").click();
  await label("Other · 文件").click();
  await text("成果").click();
  await text("成果审阅 · 0").waitFor();
  assert.equal(await label("审阅 Notes.md").isVisible(),false);
  await label("Other · 任务").click();
  await text("待审阅与对话提醒").waitFor();
  assert.equal(await label("Delivery").isVisible(),false);
  await label("返回 Paseo").click();
  await label("办公模式").click();
  await text("今天想做什么？").waitFor();
  await page.getByText(/当前文件夹.*Other/).last().waitFor();
  assert.equal(await label("打开最近文件 Notes.md").isVisible(),false);
  await label("新对话 · Demo").click();
  await label("打开最近文件 Notes.md").waitFor();
  console.log("Verified quotes, attachment restoration, saved tasks and revision approval");
  for (const width of [1400,850,480]) {
    await page.setViewportSize({width,height:900});
    const image = page.locator('[data-testid="folio-writing-root"] img[src^="data:image/svg+xml"]:visible').first();
    await image.waitFor();
    const result = await image.evaluate(async node=>{
      await node.decode();
      return [node.naturalWidth/node.naturalHeight,getComputedStyle(node).objectFit];
    });
    assert.deepEqual(result,[4,"cover"]);
    console.log("Verified proportional landscape at",width);
  }
  await prompt.fill("会议记录");
  await label("添加附件").click();
  await text("办公模板").click();
  await text("整理要点").click();
  await text("放入输入框").click();
  await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="办公任务" && window.scrollX===0);
  assert.match(await prompt.inputValue(),/^会议记录[\s\S]+待确认事项/);
  console.log("Verified compact template insertion and composer focus");
} catch(error) {
  if(page)console.error((await page.locator("body").innerText()).slice(-600));
  throw error;
} finally {
  host.kill();
  await browser?.close();
}
