import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {find,life}=createRequire(import.meta.url)('../web/js/person.js');
const credits=t=>t.credits;
test('a person is found as an actor or a director, with their photo when there is one',()=>{
  const pool=[{by:'Ana',byId:'p1',byImage:'',credits:[['Léo','Rôle',{id:'p2',image:'/x'}]]},{by:'Ana',byId:'p1',byImage:'/ana',credits:[]}];
  assert.deepEqual(find('Léo',pool,credits),{id:'p2',image:'/x'});
  assert.deepEqual(find('Ana',pool,credits),{id:'p1',image:'/ana'});
  assert.equal(find('Zoé',pool,credits),null);
  assert.equal(find('Léo',[{by:'',credits:[['Léo','Rôle']]}],credits),null);
});
test('the life line says only what is known',()=>{
  assert.equal(life({born:1941,died:2019,country:'Japon'}),'1941 – 2019 · Japon');
  assert.equal(life({born:1980}),'Naissance en 1980');
  assert.equal(life({country:'France'}),'France');
  assert.equal(life(null),'');
});
