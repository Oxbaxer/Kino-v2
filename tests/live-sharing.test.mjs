import './lang.mjs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {resolveItem,controls,canKeep}=createRequire(import.meta.url)('../web/js/live-sharing.js');
const series={id:'s',kind:'serie',episodeList:[{id:'one',season:2,ep:4}]};
test('remote and group queues resolve only visible media, including episodes',()=>{
  assert.equal(resolveItem([series],'gone'),null);
  assert.deepEqual(resolveItem([series],'one'),{id:'s',season:2,ep:4});
  assert.deepEqual(resolveItem([{id:'m',kind:'film'}],'m'),{id:'m'});
});
test('join only, offline and disabled profiles get different controls',()=>{
  const flags={play:true,together:true,create:false,download:true,cast:true};
  assert.deepEqual(controls(flags,false),{join:true,create:false,cast:true,download:true});
  for(const off of [controls(flags,true),controls({...flags,play:false},false)])assert.ok(!Object.values(off).some(Boolean));
});
test('copies need current rights and a visible title when online',()=>{
  const r={filmId:'one',status:'done'};
  assert.ok(canKeep(r,[series],{download:true,play:true},false));
  assert.ok(!canKeep(r,[],{download:true,play:true},false));
  assert.ok(!canKeep(r,[],{download:false,play:true},true));
});
test('a Chromecast goes on with the next episode; a Kino television does it by itself',()=>{
  const at=(chromecast,autoNext=true)=>{
    const code=readFileSync(new URL('../web/js/player.js',import.meta.url),'utf8').match(/  function chain\(\) \{[\s\S]*?\n  \}/)[0];
    let played=0;
    const state={after:[2,1],media:{casting:()=>true,chromecast:()=>chromecast}};
    runInNewContext(code+';chain()',{state,ended:()=>true,window:{KinoPrefs:{read:()=>({autoNext})}},playNext:()=>played++});
    return played;
  };
  assert.equal(at(true),1);
  assert.equal(at(false),0);
  assert.equal(at(true,false),0);
});
test('a short MP4 is validated by content rather than an arbitrary megabyte',()=>{
  const {mp4}=createRequire(import.meta.url)('../web/js/copy-store.js');
  assert.equal(mp4(Uint8Array.from([0,0,0,20,102,116,121,112])),true);
  assert.equal(mp4(Buffer.from('<html>Example</html>')),false);
  assert.equal(mp4(new Uint8Array()),false);
});
test('offline navigation retrieves the shell and leaves the server alone',async()=>{
  const listeners={};
  const origin='http://localhost:18765';
  const self={addEventListener:(name,fn)=>listeners[name]=fn};
  runInNewContext(readFileSync(new URL('../web/offline-sw.js',import.meta.url),'utf8'),{
    self,location:{origin},URL,fetch:async()=>{throw Error('offline');},
    caches:{open:async()=>({match:async path=>path==='/'?'shell':undefined})}
  });
  const call=path=>{
    let response;
    listeners.fetch({request:{method:'GET',url:origin+path},respondWith:r=>response=r});
    return response;
  };
  assert.equal(await call('/'),'shell');
  assert.equal(call('/server/Users/Me'),undefined);
});
test('a removed library is not available on the next offline start',()=>{
  const r={filmId:'one',status:'done'};
  assert.equal(canKeep(r,[],{download:true,play:true,allowed:[]},true),false);
  assert.equal(canKeep(r,[],{download:true,play:true,allowed:['one']},true),true);
});
test('offline shell excludes APIs and query strings',()=>{
  const {asset}=createRequire(import.meta.url)('../web/offline-sw.js');
  for(const path of ['/server/Users/Me','/keys-api/invitation/x','/gestion/','/js/a.js?x=1','/server/a.js'])assert.equal(asset(path),false);
  for(const path of ['/','/js/app.js','/css/live.css','/gestion/downloads.js'])assert.equal(asset(path),true);
});