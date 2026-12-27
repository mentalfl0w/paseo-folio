import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const tests=readdirSync('tests').filter(file=>file.endsWith('.cjs')).sort();
if(!tests.length) throw Error('No tests found');
const failed=[];
for(const f of tests){
  const r=spawnSync(process.execPath,['tests/'+f],{encoding:'utf8',timeout:120000});
  if(r.status!==0){
    console.error('FAIL',f,r.error??r.stderr,r.stdout);
    failed.push(f);
  }else console.log('PASS',f);
}
console.log(tests.length-failed.length,'/',tests.length,'passed');
if(failed.length)process.exitCode=1;
