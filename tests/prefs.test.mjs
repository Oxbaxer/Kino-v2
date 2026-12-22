import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=name=>createRequire(import.meta.url)('../web/js/'+name+'.js');
const {clean,startTracks,pickTracks}=load('prefs');
const {arrange,shift}=load('home-order');
const audio=(index,lang,isDefault=false)=>({index,lang,isDefault});
const sub=(index,lang,o={})=>({index,lang,label:lang,vttUrl:'/x',...o});
const p=o=>clean(o);
test('old « Bandeau » choice becomes a strong background, unknown values fall back',()=>{
  assert.deepEqual([clean({look:'band'}).look,clean({look:'band'}).bg],['shadow','strong']);
  assert.equal(clean({size:'huge'}).size,'m');
  assert.equal(clean({autoNext:false}).autoNext,false);
  assert.equal(clean(null).position,'bottom');
});
test('the demo player still starts from the same two choices',()=>{
  assert.deepEqual(startTracks(p({audio:'vo'})),{audio:'vo',subs:'fr'});
  assert.deepEqual(startTracks(p({})),{audio:'vf',subs:'none'});
});
test('real tracks: French sound first, French subtitles only when the sound is not French',()=>{
  const both=[audio(1,'eng',true),audio(2,'fre')],subs=[sub(3,'fre',{label:'Français (forcés)'}),sub(4,'fra'),sub(5,'eng')];
  assert.deepEqual(pickTracks(p({}),both,subs),{audioIndex:2,subtitleIndex:-1});
  assert.deepEqual(pickTracks(p({audio:'vo'}),both,subs),{audioIndex:1,subtitleIndex:4});
  assert.deepEqual(pickTracks(p({}),[both[0]],subs),{audioIndex:1,subtitleIndex:4});
  assert.deepEqual(pickTracks(p({audio:'vo',subs:'never'}),both,subs),{audioIndex:1,subtitleIndex:-1});
  assert.equal(pickTracks(p({subs:'always'}),both,[subs[2]]).subtitleIndex,5);
});
test('an unknown language is never taken for a foreign one, and image subtitles are not chosen alone',()=>{
  assert.equal(pickTracks(p({}),[audio(1,'')],[sub(2,'fre')]).subtitleIndex,-1);
  assert.equal(pickTracks(p({}),[audio(1,'eng')],[sub(2,'fre',{vttUrl:null})]).subtitleIndex,-1);
  assert.deepEqual(pickTracks(p({}),[],[]),{audioIndex:undefined,subtitleIndex:-1});
});
test('home rows follow the viewer’s order; a new row keeps its usual neighbour',()=>{
  const rows=['resume','next','picks','best'].map(id=>({id}));
  const ids=o=>arrange(rows,o).map(r=>r.id);
  assert.deepEqual(ids(undefined),['resume','next','picks','best']);
  assert.deepEqual(ids({order:['best','resume','picks'],hidden:[]}),['best','resume','next','picks']);
  assert.deepEqual(ids({order:['gone','picks','resume','next','best']}),['picks','resume','next','best']);
  assert.deepEqual(arrange(rows,{order:[],hidden:['picks']}).map(r=>r.hidden),[false,false,true,false]);
});
test('moving a row stops at both ends',()=>{
  assert.deepEqual(shift(['a','b','c'],'b',-1),['b','a','c']);
  assert.deepEqual(shift(['a','b','c'],'a',-1),['a','b','c']);
  assert.deepEqual(shift(['a','b','c'],'c',1),['a','b','c']);
});
