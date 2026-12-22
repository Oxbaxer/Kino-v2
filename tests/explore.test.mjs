import './lang.mjs';
﻿import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {groups, find, search} = createRequire(import.meta.url)('../web/js/explore.js');
const films = [
  {id:'dune',kind:'film',title:'Dune',by:'Denis Villeneuve',mins:155,year:2021,genres:['Science-fiction']},
  {id:'arrival',kind:'film',title:'Premier Contact',by:'Denis Villeneuve',mins:116,year:2016,genres:['Science-fiction']},
  {id:'bear',kind:'serie',title:'The Bear',by:'Christopher Storer',year:2022,genres:['Série']},
  {id:'playtime',kind:'film',title:'Playtime',by:'Jacques Tati',mins:124,year:1967,genres:['Comédie']}
];
test('director and genre collections run chronologically and leave the input alone', () => {
  for (const [mode,key] of [['auteurs','Denis Villeneuve'],['genres','Science-fiction']])
    assert.deepEqual(find(films,mode,key).items.map(t=>t.id),['arrival','dune']);
  assert.equal(films[0].id,'dune');
});
test('decades are newest first, films only and no empty years', () => {
  assert.deepEqual(groups(films,'epoques').map(g=>g.key),['2020','2010','1960']);
  assert.equal(find(films,'epoques','2020').items.length,1);
});
test('cycles never reveal missing or excluded titles even by direct route', () => {
  assert.ok(find(films,'cycles','langages'));
  assert.equal(find(films.slice(1),'cycles','langages'),undefined);
  assert.deepEqual(groups([], 'cycles'),[]);
  assert.equal(find([], 'auteurs','Denis Villeneuve'),undefined);
  assert.deepEqual(groups(films, 'constructor'),[]);
});
test('search combines words, years and names without accents, with title matches first', () => {
  assert.equal(search(films,'villeneuve science 2016')[0].id,'arrival');
  assert.equal(search(films,'comedie')[0].id,'playtime');
  assert.equal(search(films,'bear')[0].id,'bear');
  assert.equal(search(films,'science fiction').length,2);
  assert.equal(search(films,'dune')[0].id,'dune');
  assert.equal(search(films,'   ').length,4);
});
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('the rendered programme counts films, names their duration and respects profile changes', () => {
  const window = {KinoData:{titles:films.map(t=>({...t,palette:['#000']}))}, KinoRights:{allowed:()=>true},
    KinoArt:{esc:String,poster:()=>'',backdrop:()=>''}, KinoViews:{card:t=>t.title}};
  runInNewContext(readFileSync(new URL('../web/js/explore.js',import.meta.url),'utf8'),{tr,trn,window});
  const page = window.KinoExplore.page;
  assert.match(page('cycles','langages').html,/2 films · 4 h 31/);
  assert.match(page('auteurs').html,/1 film</);
  assert.doesNotMatch(page('genres').html,/object Object/);
  window.KinoRights.allowed = t => t.id === 'arrival';
  assert.doesNotMatch(page('cycles','langages').html,/Dune|Les mots et le pouvoir/);
});
