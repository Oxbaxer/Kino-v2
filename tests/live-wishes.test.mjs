import './lang.mjs';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=name=>createRequire(import.meta.url)('../web/js/'+name+'.js');
const {asTitle,stepOf,seasonsText,pickSeason,onlyNew,actions,notices}=load('live-wishes');
const {film,person}=load('links');
test('a catalogue result becomes a v2 card without a missing poster',()=>{
  const t=asTitle({kind:'tv',tmdbId:12,title:'Dark',year:2017,poster:null,overview:'Texte'});
  assert.deepEqual([t.id,t.kind,t.line],['tv-12','serie','Texte']);
  assert.equal(t.palette.length,3);
  assert.deepEqual(asTitle({kind:'tv',tmdbId:12,title:'Dark'}).palette,t.palette);
});
test('request states follow the four steps',()=>{
  assert.equal(stepOf('pending'),0);
  assert.equal(stepOf('approved'),1);
  assert.equal(stepOf('downloading'),2);
  assert.equal(stepOf('incomplete'),2);
  assert.equal(stepOf('available'),3);
});
test('seasons are chosen one by one, none means the whole series',()=>{
  assert.deepEqual(pickSeason('all',4),[4]);
  assert.deepEqual(pickSeason([4],2),[2,4]);
  assert.equal(pickSeason([4],4),'all');
  assert.equal(seasonsText({kind:'tv',seasons:[2,4]}),'Saisons 2, 4');
  assert.equal(seasonsText({kind:'movie',seasons:null}),'');
});
test('what can be done depends on the request and the library',()=>{
  assert.deepEqual(actions('movie',null,false),{ask:true,cancel:false,open:false});
  assert.deepEqual(actions('movie',null,true),{ask:false,cancel:false,open:true});
  assert.deepEqual(actions('tv',{status:'available'},true),{ask:true,cancel:false,open:true});
  assert.deepEqual(actions('tv',{status:'pending'},false),{ask:false,cancel:true,open:false});
  assert.deepEqual(actions('movie',{status:'downloading'},false),{ask:false,cancel:false,open:false});
  assert.equal(actions('movie',{status:'incomplete'},false).ask,true);
  assert.equal(actions('movie',{status:'refused'},false).ask,true);
});
test('pages of the catalogue never repeat a title',()=>{
  const seen=new Set();
  assert.equal(onlyNew(seen,[{kind:'tv',tmdbId:1},{kind:'movie',tmdbId:1}]).length,2);
  assert.equal(onlyNew(seen,[{kind:'tv',tmdbId:1}]).length,0);
});
test('notices tell what arrived or was refused, newest first, and nothing else',()=>{
  const base={kind:'tv',tmdbId:1,title:'Dark'};
  const list=notices([
    {...base,id:'a',status:'available',availableAt:'2026-12-20T10:00:00Z',events:[{at:'2026-12-21T10:00:00Z',added:2}]},
    {...base,id:'b',status:'refused',updatedAt:'2026-12-19T10:00:00Z',reason:'Trop lourd'},
    {...base,id:'c',status:'pending',updatedAt:'2026-12-22T10:00:00Z'}],new Set(['a']));
  assert.equal(list.length,3);
  assert.match(list[0].text,/2 nouveaux épisodes/);
  assert.match(list[2].text,/Trop lourd/);
  assert.equal(list[0].seen,false);
});
const pool=[
  {id:'a',title:'A',year:2000,by:'Ann',credits:[['Bob','x'],['Cat','y']]},
  {id:'b',title:'B',year:2001,by:'Ann',credits:[['Bob','z']]},
  {id:'c',title:'C',year:2002,by:'Dan',credits:[['Cat','y']]},
  {id:'d',title:'D',year:2003,by:'Eve',credits:[]}];
test('links between films say why, strongest first',()=>{
  const links=film(pool[0],pool,[]);
  assert.deepEqual(links.map(l=>l.t.id),['b','c']);
  assert.match(links[0].why[0],/Même réalisation : Ann/);
  assert.match(links[1].why[0],/Cat joue dans les deux/);
  assert.match(film(pool[3],pool,[{title:'Saga',items:[pool[3],pool[0]]}])[0].why[0],/Même saga : Saga/);
});
test('a person gathers films and frequent partners',()=>{
  const p=person('Ann',pool);
  assert.deepEqual(p.films.map(f=>f.t.id),['a','b']);
  assert.deepEqual(p.partners.map(x=>x.name),['Bob']);
  assert.equal(person('Nobody',pool),null);
});
test('the page loads every live module, and the lab gives them the v1 services',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const page=read('web/index.html'),conf=read('docker/lab.conf');
  for(const name of ['live-library','live-list','live-journal','live-wishes','live-avatar','links'])assert.ok(page.includes('js/'+name+'.js'),name);
  for(const name of ['ratings','requests'])assert.ok(conf.includes('/gestion/'+name+'.js'),name);
});
