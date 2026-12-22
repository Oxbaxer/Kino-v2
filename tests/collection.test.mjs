import './lang.mjs';
﻿import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {groups,ordered,edition,bonus,credits} = createRequire(import.meta.url)('../web/js/collection.js');
const pool = ['signal','aube','echo','drive','bladerunner','dune','dune2'].map((id,i)=>({id,year:2000+i,kind:'film'}));
test('saga chronology differs from release order without mutation',()=>{
  const saga=groups(pool,'sagas').find(g=>g.key==='orbite');
  assert.deepEqual(ordered(saga,true).map(t=>t.id),['aube','signal','echo']);
  assert.deepEqual(ordered(saga,false).map(t=>t.id),['signal','aube','echo']);
});
test('hidden films cannot surface through collections or cast',()=>{
  const limited=pool.filter(t=>t.id==='drive');
  assert.deepEqual(groups(limited,'sagas'),[]);
  const ryan=groups(limited,'acteurs').find(g=>g.key==='Ryan Gosling');
  assert.deepEqual(ryan.items.map(t=>t.id),['drive']);
  assert.equal(credits('missing').length,0);
});
test('editions have a default and a distinct runtime',()=>{
  assert.equal(edition('signal',99).mins,106);
  assert.equal(edition('signal',1).mins,122);
  assert.equal(edition('drive',0),undefined);
});
test('bonus playback uses a separate duration and rejects unknown indexes',()=>{
  assert.ok(bonus('signal',0).seconds>0);
  assert.equal(bonus('signal',42),undefined);
  assert.equal(bonus('unknown',0),undefined);
});
test('disc shelf lists only visible films with alternate cuts or extras',()=>{
  const {discs}=createRequire(import.meta.url)('../web/js/collection.js');
  assert.deepEqual(discs(pool.slice(0,4)).map(t=>t.id),['signal','aube','echo']);
  assert.deepEqual(discs([]),[]);
});
