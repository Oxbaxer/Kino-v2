import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const load=createRequire(import.meta.url);
const {seasons,wanted,following}=load('../web/js/live-copies.js');
const ep=(season,n)=>({id:'e'+season+n,season,ep:n,title:'Épisode '+n,mins:30});
const series={id:'s',kind:'serie',title:'Station',episodeList:[ep(1,1),ep(1,2),ep(2,1),ep(0,1)]};
const copy=(season,number,status='done')=>({filmId:'e'+season+number,status,series:{id:'s',season,number}});
test('a season is offered with its episodes, a single episode is not a season',()=>{
  assert.deepEqual(seasons(series),[{season:1,count:2}]);
  assert.deepEqual(seasons({kind:'film'}),[]);
});
test('a season keeps only what this device lacks, a failed copy is asked again',()=>{
  const kept={e11:copy(1,1),e12:copy(1,2,'failed')};
  const has=id=>kept[id]||null;
  assert.deepEqual(wanted(series,'season:1',has).map(e=>e.id),['e12']);
  assert.deepEqual(wanted(series,'e21',has).map(e=>e.id),['e21']);
  assert.deepEqual(wanted(series,'e11',has),[]);
  assert.deepEqual(wanted({id:'f',kind:'film'},'',()=>null).map(e=>e.id),['f']);
});
test('offline, the next episode is the next one kept, never a bonus nor another series',()=>{
  const list=[copy(2,1),copy(0,1),copy(1,4),copy(1,2,'failed'),{...copy(1,3),series:{id:'other',season:1,number:3}},{filmId:'f',status:'done'}];
  assert.equal(following(list,copy(1,1)).filmId,'e14');
  assert.equal(following(list,copy(1,4)).filmId,'e21');
  assert.equal(following(list,copy(2,1)),null);
  assert.equal(following(list,{filmId:'f'}),null);
});
test('every script the lab adds to the page is kept for an offline start',()=>{
  const {asset}=load('../web/offline-sw.js');
  const conf=readFileSync(new URL('../docker/lab.conf',import.meta.url),'utf8');
  const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
  const paths=[...(conf+html).matchAll(/(?:src|href)="((?:\/gestion\/|js\/|css\/|icons\/|manifest)[^"]+)"/g)].map(m=>'/'+m[1].replace(/^\//,''));
  assert.ok(paths.length>60);
  for(const p of paths)assert.equal(asset(p),true,p);
});
