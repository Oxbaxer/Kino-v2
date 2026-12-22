import './lang.mjs';
﻿import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {remaining, pauseInfo, shouldRotate} = createRequire(import.meta.url)('../web/js/cinema.js');
test('remaining time is rounded without a zero-minute ending', () => {
  assert.equal(remaining(3600), '1 h');
  assert.equal(remaining(3660), '1 h 01');
  assert.equal(remaining(59), 'moins d’une minute');
  assert.equal(remaining(-1), '');
});
test('pause information describes the active chapter and skips trailers and credits ending', () => {
  const ch = {n: 3, name: 'Le départ'};
  assert.equal(pauseInfo(ch, 180, false), 'Chapitre 3 · Le départ  —  Encore 3 min');
  assert.equal(pauseInfo(ch, 125, true), '');
  assert.equal(pauseInfo(ch, 0, false), '');
});
test('featured animation respects pause, reduced motion and visibility', () => {
  assert.equal(shouldRotate(false,false,true),true);
  assert.equal(shouldRotate(true,false,true),false);
  assert.equal(shouldRotate(false,true,true),false);
  assert.equal(shouldRotate(false,false,false),false);
});
test('the paused episode matches the minutes on the title page', () => {
  assert.equal(remaining(675), '11 min');
});
