// Offline checks first. Optional HTTP checks never sign in or change the server.
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const cwd = fileURLToPath(new URL('.',import.meta.url));
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const config = JSON.parse(execFileSync('docker',['compose','--env-file','empty.env','-p','kino-v2-lab','-f','compose.yaml','config','--format','json'],{cwd}));
assert.equal(config.name,'kino-v2-lab');
assert.ok(config.networks.default.internal);
for (const v of Object.values(config.volumes)) assert.ok(v.name.startsWith(config.name+'_') && !v.external);
for (const [name,s] of Object.entries(config.services)) {
  assert.ok(!s.privileged && !s.container_name && !s.network_mode);
  if(name !== 'web') assert.ok(!s.ports && !s.networks.front);
  for(const v of s.volumes) {
    assert.doesNotMatch(v.source,/docker\.sock|\.env|[\\/]docker[\\/]media/);
    if(v.type==='bind') assert.ok(v.read_only && existsSync(v.source),v.source);
  }
}
assert.deepEqual(config.services.web.ports.map(p=>[p.host_ip,String(p.published)]),[['127.0.0.1','18765']]);
const {modules:adapters,groups}=await import('node:module').then(({createRequire})=>createRequire(import.meta.url)('../web/js/live-admin.js'));
const modules=adapters.map(name=>'admin/'+name+'.js');
assert.deepEqual([...modules].sort(),readdirSync(new URL('../gestion/admin',import.meta.url)).map(f=>'admin/'+f).sort());
const sections=modules.flatMap(m=>[...read('../gestion/'+m).matchAll(/\.register\(\{\s*id:\s*'([^']+)'/g)].map(x=>x[1]));
assert.deepEqual(Object.values(groups).flat().sort(),[...sections].sort());
assert.ok(sections.includes('overview') && sections.includes('users') && sections.includes('libraries'));
console.log(sections.length,'admin sections:',sections.join(', '));
if(process.argv.includes('--live')){
  const get=path=>fetch('http://127.0.0.1:18765'+path,{signal:AbortSignal.timeout(6000)});
  const home=await (await get('/')).text();
  const demo=await (await get('/index.html')).text();
  for(const name of ['js/player.js','css/player.css','js/home.js','js/views.js','js/admin.js']){
    assert.ok(home.includes(name)&&demo.includes(name));
  }
  assert.ok(home.includes('js/live.js') && home.includes('js/live-media.js') && !demo.includes('js/live.js'));
  assert.doesNotMatch(home,/\/gestion\/player(?!-cast\.js")|connected-player|\/gestion\/styles/);
  for(const file of ['js/live-sharing.js','js/live-screens.js','js/live-copies.js','js/live-move.js','/gestion/player-cast.js','/gestion/cast-plus.js','/gestion/together.js','/gestion/downloads.js','js/live-account.js','css/live-account.css','/gestion/features.js','/gestion/invitation.js','/gestion/ratings.js','/gestion/requests.js','/gestion/versions.js','js/episodes.js','js/player-input.js','js/live-library.js','js/live-list.js','js/live-journal.js','js/live-wishes.js','js/live-avatar.js','js/links.js','js/person.js','css/person.css','js/install.js','js/live-health.js','js/live-setup.js','js/live-native.js','css/live-native.css','manifest.webmanifest','icons/icon-192.png','icons/icon-180.png']){
    assert.ok(home.includes(file));
    assert.equal((await get('/'+file.replace(/^\//,''))).status,200);
  }
  assert.match(home,/js\/live-admin\.js/);
  assert.match(home,/css\/live-admin\.css/);
  assert.equal((await get('/gestion/setup.js')).status,200);
  assert.equal((await get('/version.json')).status,200);
  const app=await get('/manifest.webmanifest');
  assert.match(app.headers.get('content-type'),/manifest\+json/);
  for(const icon of (await app.json()).icons)assert.equal((await get('/'+icon.src)).status,200,icon.src);
  assert.equal((await get('/gestion/')).status,404);
  for(const m of modules) assert.equal((await get('/gestion/'+m)).status,200,m);
  let response;
  for(let attempt=0;attempt<30;attempt++){
    response=await get('/server/System/Info/Public');
    if(response.ok || response.status<500) break;
    await response.body.cancel();
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  assert.equal(response.status,200,'Jellyfin is not ready');
  const info=await response.json();
  assert.equal(typeof info.StartupWizardCompleted,'boolean');
  console.log('Jellyfin',info.Version,'setup completed:',info.StartupWizardCompleted);
  for(const name of ['keys','requests','backup','cleanup']){
    const r=await get('/'+name+'-api/health');
    console.log(name,r.status);
    assert.ok(r.ok);
  }
  assert.equal((await get('/update-api/programs')).status,503);
}
