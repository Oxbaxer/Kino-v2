import './lang.mjs';
// This repository stands alone: nothing in it reads a file outside of it, and no page asks for a script it does not hold.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {join,resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const root=fileURLToPath(new URL('..',import.meta.url));
const read=f=>readFileSync(join(root,f),'utf8');
const composes=['docker','docker/serveur','installation'].flatMap(d=>readdirSync(join(root,d)).filter(f=>/^compose.*\.yaml$/.test(f)).map(f=>d+'/'+f));
test('every folder and file given to a container is in this repository',()=>{
  assert.equal(composes.length,7);
  for(const file of composes)for(const [,path] of read(file).matchAll(/^\s+- (\.\.?(?:\/[^:\s]*)?):\//gm)){
    const full=resolve(root,dirname(file),path);
    assert.ok((full+sep).startsWith(root),file+': '+path);
    assert.ok(existsSync(full),file+': '+path);
  }
});
test('every shared script a page can ask for is here',()=>{
  const {modules}=createRequire(import.meta.url)('../web/js/live-admin.js');
  const names=[...modules.map(m=>'admin/'+m+'.js'),'setup.js','download-worker.js','version.json'];
  for(const conf of ['docker/lab.conf','docker/serveur/web.conf','installation/web.conf'])
    names.push(...[...read(conf).matchAll(/src="\/gestion\/([^"]+)"/g)].map(m=>m[1]));
  for(const name of names)assert.ok(existsSync(join(root,'gestion',name)),name);
});
test('the complete installation never takes over Kino v1 by accident',()=>{
  for(const file of composes.filter(f=>f.startsWith('installation/')&&!f.includes('nvidia')))
    assert.match(read(file),/^name: \$\{KINO_PROJECT:-kino-v2-serveur\}$/m,file);
});
test('both update jobs work in the installation folder, where its .env is',async()=>{
  const {updateScript}=await import('../services/updater/lib.mjs');
  const {programScript}=await import('../services/updater/programs.mjs');
  for(const script of [updateScript(),programScript()]){
    assert.match(script,/^cd ("\$KINO_DIR\/installation"|installation) \|\| fail copy$/m);
    assert.doesNotMatch(script,/^cd .*docker/m);
  }
});
test('the updater reads its own container, never one found by name, so it cannot act on another Kino',()=>{
  const server=read('services/updater/server.mjs');
  assert.match(server,/^const SELF = hostname\(\);$/m);
  assert.doesNotMatch(server,/UPDATER_CONTAINER|containers\/kino-updater/);
  assert.doesNotMatch(read('installation/compose.yaml').split('  kino-updater:')[1],/^    hostname:/m);
});

test('qBittorrent starts after the service that writes its first settings',()=>{
  const compose=readFileSync(new URL('../installation/compose.downloads.yaml',import.meta.url),'utf8').replace(/\r/g,'');
  const qbit=compose.match(/\n  qbittorrent:\n([\s\S]*?)\n\n/)[1];
  assert.match(qbit,/depends_on:[\s\S]*kino-requests:\n\s+condition: service_started/);
});
