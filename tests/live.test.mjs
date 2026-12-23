import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('the lab serves the canonical mockup, never a parallel shell or v1 player',()=>{
  const conf=read('docker/lab.conf');
  assert.match(conf,/location = \/ \{[^}]*\/index\.html/);
  assert.doesNotMatch(conf,/connected|\/gestion\/player(?!-cast\.js")|\/gestion\/styles|\/gestion\/admin\/|href="\/gestion\/#\/admin/);
  for(const name of ['js/player.js','css/player.css','js/home.js','js/views.js','js/admin.js'])
    assert.ok(read('web/index.html').includes(name));
});
test('lab excludes request arguments and refreshes the Jellyfin address',()=>{
  const conf=read('docker/lab.conf');
  assert.match(conf,/location \/server\/ \{\s*access_log off;/);
  assert.match(conf,/resolver 127\.0\.0\.11/);
  assert.match(conf,/server kino:8096 resolve;/);
});
test('a second viewing can resume even when already marked watched',()=>{
  const {episode}=createRequire(import.meta.url)('../web/js/live.js');
  const media={RunTimeTicks:240e7,UserData:{Played:true,PlaybackPositionTicks:160e7}};
  assert.equal(episode(media).seen,2/3);
  media.UserData.PlaybackPositionTicks=0;
  assert.equal(episode(media).seen,1);
  assert.match(read('web/js/views.js'),/data-restart/);
});
test('a local stop expires and never overrides a server position',()=>{
  const {resume}=createRequire(import.meta.url)('../web/js/live.js');
  const film={RunTimeTicks:240e7,UserData:{Played:true}};
  const stop={pos:160,until:Date.now()+60000};
  assert.equal(resume(film,stop),2/3);
  assert.equal(resume(film,{...stop,until:0}),0);
  assert.equal(resume(film,{...stop,pos:239}),0);
  film.UserData.PlaybackPositionTicks=120e7;
  assert.equal(resume(film,stop),.5);
});
test('real episodes preserve gaps and start at their own resume point',()=>{
  const {episode}=createRequire(import.meta.url)('../web/js/live.js');
  const ep=episode({Id:'a',IndexNumber:5,ParentIndexNumber:2,RunTimeTicks:6e9,UserData:{PlaybackPositionTicks:3e9}});
  assert.deepEqual([ep.season,ep.ep,ep.seen,ep.mins],[2,5,.5,10]);
});
test('a rejected stream change keeps the working settings',async()=>{
  const {change}=createRequire(import.meta.url)('../web/js/live-media.js');
  const current={audioIndex:2};
  await assert.rejects(change(current,'audioIndex',3,async()=>{throw Error('refused')}));
  assert.equal(current.audioIndex,2);
  assert.equal(await change(current,'audioIndex',4,async draft=>draft.audioIndex),4);
  assert.equal(current.audioIndex,4);
});
test('only actual chapter names and timestamps are used',()=>{
  const {chapters}=createRequire(import.meta.url)('../web/js/live-media.js');
  assert.deepEqual(chapters([{name:'Final',startTicks:160e7}]),[{name:'Final',at:160,n:1}]);
  assert.deepEqual(chapters([{name:'Chapter 01',startTicks:0},{name:'Intro',startTicks:60e7},{name:'',startTicks:90e7}]),
    [{name:'Chapitre 1',at:0,n:1},{name:'Générique',at:60,n:2,kind:'intro'},{name:'Chapitre 3',at:90,n:3}]);
});
