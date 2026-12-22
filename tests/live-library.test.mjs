import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=name=>createRequire(import.meta.url)('../web/js/'+name+'.js');
const {average,picture,palette,categoryOf,shelves,upNext,ratingText,sagas}=load('live-library');
const film=(id,o={})=>({id,kind:'film',mins:120,genres:[],year:2000,added:0,...o});
test('a library of its own is a category, the ordinary ones are not',()=>{
  const views=[['Films','movies'],['Séries','tvshows'],['Animés — Films','movies'],['Manga — Séries','tvshows'],['Concerts','movies'],['Musique','music']].map(([Name,CollectionType])=>({Name,CollectionType}));
  assert.deepEqual(views.map(v=>categoryOf(v,views)),['','','Animés','Manga','Concerts','']);
  const own={Name:'Mes films',CollectionType:'movies'};
  assert.equal(categoryOf(own,[own]),'','the only library of films');
});
test('the room takes the poster colour, and keeps a default without one',()=>{
  const [main,accent,deep]=palette('#804020');
  for(const c of [main,accent,deep])assert.match(c,/^#[0-9a-f]{6}$/);
  assert.notEqual(main,deep);
  assert.equal(palette(null).length,3);
});
test('home shelves come from real facts and never show an almost empty row',()=>{
  const now=Date.parse('2026-12-22');
  const pool=[1,2,3].map(n=>film('s'+n,{mins:80,rating:{imdb:8},cert:'U'}));
  const ids=shelves(pool,now).map(r=>r.id);
  for(const id of ['recent','best','never','short','family'])assert.ok(ids.includes(id),id);
  assert.ok(!shelves(pool.slice(0,2),now).some(r=>r.id==='short'));
  assert.ok(!shelves(pool.map(t=>({...t,played:true})),now).some(r=>r.id==='never'));
});
test('each category has its shelf from two titles on',()=>{
  const pool=[film('a',{category:'Animés'}),film('b',{category:'Animés',kind:'serie'}),film('c',{category:'Documentaires'}),film('d')];
  const own=shelves(pool).filter(r=>r.id.startsWith('category-'));
  assert.deepEqual(own.map(r=>[r.title,r.items.map(t=>t.id)]),[['Animés',['a','b']]]);
});
test('a series is « À suivre » only between two episodes',()=>{
  const list=[{season:1,ep:1,seen:1},{season:1,ep:2,seen:0}];
  assert.ok(upNext({kind:'serie',at:[1,2,0],episodeList:list}));
  assert.ok(!upNext({kind:'serie',at:[1,2,.4],episodeList:[list[0],{season:1,ep:2,seen:.4}]}));
  assert.ok(!upNext({kind:'serie',at:[1,1,0],episodeList:list.map(e=>({...e,seen:0}))}));
  assert.ok(!upNext({kind:'serie',at:[1,1,0],episodeList:list.map(e=>({...e,seen:1}))}));
});
test('ratings read in French and stay empty when unknown',()=>{
  assert.deepEqual(ratingText({imdb:8,rt:94}),['IMDb 8,0','Rotten Tomatoes 94 %']);
  assert.deepEqual(ratingText(null),[]);
});
test('a saga keeps only visible films, in release order, and needs two of them',()=>{
  const pool=[film('b',{year:2010}),film('a',{year:2001}),film('z')];
  const sets=[{key:'k',title:'Saga',ids:['b','a','hidden']},{key:'one',title:'Seule',ids:['z','hidden']}];
  const out=sagas(sets,pool);
  assert.deepEqual(out.map(g=>g.key),['k']);
  assert.deepEqual(out[0].items.map(t=>t.id),['a','b']);
});
test('the average colour is read from a BlurHash, and anything else is ignored',()=>{
  assert.match(average('LEHV6nWB2yk8pyo0adR*.7kCMdnj'),/^#[0-9a-f]{6}$/);
  assert.equal(average('L00000fQfQfQfQfQfQfQfQfQfQfQ'),'#000000');
  for(const bad of [undefined,'','abc','<b>nope</b>"'])assert.equal(average(bad),null);
});
test('the picture is said in plain words, and only true 4K HDR counts as such',()=>{
  assert.deepEqual(picture({Width:3840,VideoRangeType:'DOVIWithHDR10'}),{text:'4K · Dolby Vision',hdr:true});
  assert.deepEqual(picture({Width:1920,VideoRangeType:'HDR10'}),{text:'Full HD · HDR',hdr:false});
  assert.deepEqual(picture({Width:3840,VideoRangeType:'SDR'}),{text:'4K',hdr:false});
  assert.deepEqual(picture(null),{text:'Non renseignée',hdr:false});
});
