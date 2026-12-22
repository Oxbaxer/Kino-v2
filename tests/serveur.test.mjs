import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../docker/'+f,import.meta.url),'utf8');
const conf=read('serveur/web.conf'),compose=read('serveur/compose.yaml');
const subs=s=>s.split('\n').map(l=>l.trim()).filter(l=>l.startsWith('sub_filter '));
test('the real server and the laboratory open the same page',()=>{
  assert.equal(subs(conf).length,5);
  assert.deepEqual(subs(conf),subs(read('lab.conf')));
  assert.deepEqual(subs(conf),subs(read('../installation/web.conf')));
});
test('everything but the pages goes through Kino v1, films are not logged',()=>{
  assert.match(conf,/access_log off/);
  assert.deepEqual([...new Set([...conf.matchAll(/proxy_pass ([^\/;]+)/g)].map(m=>m[1]))],['$kino_v1']);
  for(const api of ['server','requests-api','keys-api','backup-api','cleanup-api','update-api','ratings','tv'])assert.match(conf,new RegExp('[(|]'+api+'[|)]'));
});
test('the v2 container only reads its pages: no storage, no Docker, no key',()=>{
  const mounts=[...compose.matchAll(/^\s+- (\S+:\S+)$/gm)].map(m=>m[1]);
  assert.equal(mounts.length,2);
  for(const m of mounts)assert.match(m,/:ro$/);
  assert.doesNotMatch(compose.replace(/^#.*$/gm,''),/docker\.sock|env_file|\.env|environment|privileged|depends_on/);
  assert.match(compose,/external: true/);
});
