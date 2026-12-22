import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {build}=createRequire(import.meta.url)('../web/js/programme.js');
const pool=['arrival','dune','chihiro','playtime','amelie','her'].map((id,i)=>({
  id,kind:'film',by:i<2?'V':id,year:2020-i
}));
test('directors follow release order and skip seen films for the next screening',()=>{
  const p=build(pool,['dune'],0).find(p=>p.director);
  assert.deepEqual(p.items.map(t=>t.id),['dune','arrival']);
  assert.equal(p.next.id,'arrival');
  assert.equal(p.count,1);
});
test('only visible films count, no single-film programmes',()=>{
  assert.deepEqual(build([pool[0],{...pool[1],kind:'serie'}],[],0),[]);
  assert.ok(build(pool.slice(2,5),[],0).every(p=>!p.director));
});
test('weekly rotation, completed programmes remain available for replay',()=>{
  const first=w=>build(pool,[],w).find(p=>!p.director).name;
  assert.notEqual(first(0),first(1));
  assert.ok(build(pool,pool.map(t=>t.id),0).every(p=>!p.next));
});
