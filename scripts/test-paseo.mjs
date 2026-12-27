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
  await text("跳过设置").click();
  await text("允许").click();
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
  for (const width of [1400,850,480]) {
    await page.setViewportSize({width,height:900});
    const image = page.locator('[data-testid="folio-writing-root"] img[src^="data:image/svg+xml"]').first();
    await image.waitFor();
    const result = await image.evaluate(async node=>{
      await node.decode();
      return [node.naturalWidth/node.naturalHeight,getComputedStyle(node).objectFit];
    });
    assert.deepEqual(result,[4,"cover"]);
    console.log("Verified proportional landscape at",width);
  }
} catch(error) {
  if(page)console.error((await page.locator("body").innerText()).slice(-600));
  throw error;
} finally {
  host.kill();
  await browser?.close();
}
