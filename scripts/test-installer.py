"""POSIX fault injection for the shared Node installer. No real Paseo state."""
import tempfile,os,pathlib,subprocess
from pathlib import Path
installer=Path(__file__).resolve().parents[1]/'windows/install.mjs'
with tempfile.TemporaryDirectory(prefix="安装 space ") as t:
 root=Path(t)
 shim=root/'paseo'
 shim.write_text("""#!/usr/bin/env node
const fs=require("node:fs"),file='entry.json',action=process.argv[3];
if(action==='install')fs.writeFileSync(file,JSON.stringify([{id:'paseo-folio',path:process.cwd()+'/current',enabled:true,status:'running'}]));
if(action==='reload'&&fs.existsSync('fail')){fs.unlinkSync('fail');process.exit(2)}
console.log(fs.existsSync(file)?fs.readFileSync(file,'utf8'):'[]');
""")
 shim.chmod(0o700)
 d=root/'PaseoFolio'
 def run(op,rc):
  result=subprocess.run(['node',installer,op],env=dict(os.environ,PATH=t+':'+os.environ['PATH'],XDG_DATA_HOME=t),capture_output=True)
  assert result.returncode==rc,result
 run('install',0)
 (d/'current/marker').write_text('original')
 (d/'fail').touch()
 run('install',1)
 assert (d/'current/marker').read_text()=='original' and not (d/'fail').exists()
 run('install',0)
 (d/'fail').touch()
 run('rollback',1)
 assert (d/'previous/marker').read_text()=='original' and not (d/'current/marker').exists()
 run('rollback',0)
 assert (d/'current/marker').read_text()=='original'
 (d/'update.lock').write_text('concurrent')
 run('install',1)
 run('rollback',1)
 run('status',0)
 assert (d/'current/marker').read_text()=='original' and (d/'update.lock').exists()
 (d/'update.lock').unlink()
 print('PASS concurrent update rejected, status available')
 (d/'entry.json').write_text('[{"id":"paseo-folio","path":"/elsewhere","enabled":true}]')
 run('install',1)
 assert (d/'current/marker').read_text()=='original'
 print('PASS simulated reload failure during update and rollback, successful retry, other source preserved')
