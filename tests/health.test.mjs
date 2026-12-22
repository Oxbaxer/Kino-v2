import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=createRequire(import.meta.url);
test('the shield says out loud what it shows',()=>{
  const {label}=load('../web/js/live-health.js');
  assert.equal(label(0,0),'Administration du serveur');
  assert.equal(label(1,0),'Administration du serveur : 1 demande en attente');
  assert.equal(label(2,1),'Administration du serveur : 2 demandes en attente, 1 point à regarder');
});
test('installing Kino is offered only where it can work',()=>{
  const {way}=load('../web/js/install.js');
  assert.equal(way({standalone:true,prompt:true}),'done');
  assert.equal(way({app:true}),'none');
  assert.equal(way({tv:true,prompt:true}),'none');
  assert.equal(way({prompt:true}),'button');
  assert.equal(way({ios:true}),'ios');
  assert.equal(way({}),'menu');
  assert.equal(way({insecure:true}),'none');
});
