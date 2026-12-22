import './lang.mjs';
﻿import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {rank}=createRequire(import.meta.url)('../web/js/picks.js');
const pool=['a','b','c','d','e'].map((id,i)=>({id,title:id,kind:'film',by:i<2?'X':id,genres:[i<3?'Drame':'Animation']}));
const loved={id:'a',stars:5,date:'2026-03-01'};
test('a loved film leads to the same director, avoiding repeats and resumed titles',()=>{
  const results=rank(pool,{journal:[loved],started:['c'],seen:['d']});
  assert.deepEqual(results.map(x=>x.t.id),['b','e']);
  assert.match(results[0].reason,/X/);
});
test('old ratings are superseded and excluded titles give no signals',()=>{
  const entries=[loved,{...loved,date:'2026-04-02',stars:1}];
  assert.equal(rank(pool,{journal:entries})[0].score,0);
  assert.equal(rank(pool.slice(1),{journal:[loved]})[0].score,0);
});
test('explicit tastes and the watchlist influence choices independently',()=>{
  assert.equal(rank(pool,{genres:['Animation']})[0].t.id,'d');
  assert.equal(rank(pool,{list:['e']})[0].t.id,'e');
  assert.equal(rank(pool,{list:['e'],off:true})[0].score,0);
});
test('cold starts mix genres, empty profiles stay empty, and picks are deterministic',()=>{
  assert.deepEqual(rank([],{}),[]);
  assert.deepEqual(rank(pool,{}).slice(0,2).map(x=>x.t.id),['a','d']);
  assert.deepEqual(rank(pool,{}),rank(pool,{}));
});
