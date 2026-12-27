import './verify.mjs';
import {mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
mkdirSync('dist',{recursive:true});
// npm_execpath identifies the script runner. Under Bun it is a native binary.
// Use npm's pack format for every runner, including direct Node invocation.
const args = ['pack', '--json', '--ignore-scripts', '--pack-destination', 'dist'];
const windows = process.platform === 'win32';
const output = execFileSync(
  windows ? 'cmd.exe' : 'npm',
  windows ? ['/d', '/c', 'npm.cmd', ...args] : args,
  { encoding: 'utf8', maxBuffer: 4194304 }
);
const [pack] = JSON.parse(output);
const files=new Set(pack.files.map(f=>f.path));
for(const file of ['package.json','paseo-plugin.json','brand/Folio.png','index.server.ts','index.client.tsx','LICENSE','README.md','README.zh-CN.md','server/office-engine.js','client/landscape.tsx','notices/OpenWork.txt'])assert(files.has(file),file);
for(const f of files)assert(!/^(tests|office|scripts|windows|dist|node_modules)\/|(^|\/)\.env|\.log$/.test(f),f);
console.log(pack.filename,files.size,'files',pack.integrity);
