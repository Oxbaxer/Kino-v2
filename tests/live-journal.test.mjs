import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=name=>createRequire(import.meta.url)('../web/js/'+name+'.js');
const {read,toEntry,build,apply,diff}=load('live-journal');
const {merge,changes,owners}=load('live-list');
const stored={id:'e1',filmId:'f1',title:'Dune',date:'2026-12-01',year:2021,runtime:155,rating:4,dirId:'d',dirName:'Denis Villeneuve',where:'disc',note:'Bien',addedAt:'2026-12-01T10:00:00.000Z'};
test('entries written by Kino v1 are read, broken ones are skipped',()=>{
  const prefs={'kino.log.e1':JSON.stringify(stored),'kino.log.bad':'{',other:'x','kino.log.nodate':JSON.stringify({id:'n',title:'X'})};
  const list=read(prefs);
  assert.equal(list.length,1);
  const e=toEntry(list[0]);
  assert.deepEqual([e.key,e.id,e.stars,e.note,e.date,e.where],['e1','f1',4,'Bien','2026-12-01','disc']);
});
test('a change keeps every v1 field and every unrelated preference',()=>{
  const before={'kino.log.e1':JSON.stringify(stored),layout:'dark',empty:null};
  const next=apply(before,{put:[{key:'e1',stars:5,note:'Revu',date:'2026-12-02',where:'kino'}],drop:[]});
  assert.equal(next.layout,'dark');
  assert.ok(!('empty' in next));
  const saved=JSON.parse(next['kino.log.e1']);
  assert.deepEqual([saved.rating,saved.note,saved.dirName,saved.runtime,saved.where],[5,'Revu','Denis Villeneuve',155,'kino']);
  assert.ok(!('kino.log.e1' in apply(before,{put:[],drop:['e1']})));
});
test('a new entry copies the title so it survives the library',()=>{
  const e=build({id:'f2',date:'2026-12-22',stars:0,note:''},{title:'Her',year:2013,mins:126,by:'Spike Jonze',byId:'sj'},'k2');
  assert.deepEqual([e.key,e.title,e.mins,e.by,e.where],['k2','Her',126,'Spike Jonze','kino']);
  const raw=JSON.parse(apply({},{put:[e],drop:[]})['kino.log.k2']);
  assert.deepEqual([raw.id,raw.filmId,raw.title,raw.runtime,raw.dirId],['k2','f2','Her',126,'sj']);
});
test('only what changed is sent',()=>{
  const a={key:'a',stars:1},b={key:'b',stars:2};
  const d=diff([a,b],[{...a,stars:3},{key:'c',stars:0}]);
  assert.deepEqual(d.put.map(e=>e.key),['a','c']);
  assert.deepEqual(d.drop,['b']);
});
test('the server decides what is in the list, this device keeps the order',()=>{
  assert.deepEqual(merge(['c','gone','a'],['a','b','c']),['c','a','b']);
  assert.deepEqual(changes(['a','b'],['b','c']),{add:['c'],remove:['a']});
});
test('episodes stored in the playlist stand for their series',()=>{
  const items=[{Id:'e1',SeriesId:'s',PlaylistItemId:'1'},{Id:'e2',SeriesId:'s',PlaylistItemId:'2'},{Id:'m',PlaylistItemId:'3'}];
  assert.deepEqual([...owners(items)],[['s',['1','2']],['m',['3']]]);
});
