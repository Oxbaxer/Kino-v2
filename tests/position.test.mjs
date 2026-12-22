import './lang.mjs';
﻿import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {remember, recall} = createRequire(import.meta.url)('../web/js/position.js');
test('Back returns to the exact shelf, including repeated posters', () => {
  const links = ['a','b','a'];
  const mark = remember('#/', links, 2, 625, 115);
  assert.deepEqual(recall(mark, '#/', links, 205), {index:2,y:715});
});
test('A different page or a removed title never selects an unrelated poster', () => {
  const mark = remember('#/films',['a'],0,625,115);
  assert.equal(recall(mark,'#/series',['a'],115),null);
  assert.equal(recall(mark,'#/films',['b'],115),null);
});
test('Reordered posters keep the same title, scroll never goes negative', () => {
  const mark = remember('#/films',['a','b'],1,10,110);
  assert.deepEqual(recall(mark,'#/films',['b','a'],10),{index:0,y:0});
});
test('Remote Back is reserved for a linked detail page without an open layer', () => {
  const {canReturn} = createRequire(import.meta.url)('../web/js/position.js');
  assert.equal(canReturn('#/titre/a', '#/titre/a', false), true);
  assert.equal(canReturn('#/titre/a', '#/titre/a', true), false);
  assert.equal(canReturn('#/titre/a', null, false), false);
  assert.equal(canReturn('#/films', '#/films', false), false);
});
test('Grid edges stop instead of jumping to an unrelated filter', () => {
  const {gridStep} = createRequire(import.meta.url)('../web/js/grid-step.js');
  const rows = [0,0,0,360,360,360,720];
  assert.equal(gridStep(rows,6,'left'),6);
  assert.equal(gridStep(rows,6,'right'),6);
  assert.equal(gridStep(rows,6,'up'),3);
  assert.equal(gridStep(rows,5,'down'),6);
  assert.equal(gridStep(rows,3,'right'),4);
  assert.equal(gridStep(rows,1,'up'),null);
});
