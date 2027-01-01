// Tests of what « Changer de disque » says (admin/move-disk.js). node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../web/js/i18n.js';
import '../admin/move-disk.js';

const { around, percent, timeLeft, reasonText, goesAlone, stageOf, shown } = globalThis.KinoAdminDisk;
const units = [{ what: 'main', path: 'C:/Bibliotheque' }];
const run = (change) => ({ state: 'failed', target: 'move', step: 'move', reason: 'room', move: { what: 'main', from: 'C:/Bibliotheque', to: 'D:/Bibliotheque' }, ...change });

test('what is going on, and nothing to resume once it was done another way', () => {
  assert.equal(stageOf({ units, run: run() }), 'failed');
  assert.equal(stageOf({ units: [{ what: 'main', path: 'D:/Bibliotheque' }], run: run() }), '');
  assert.equal(stageOf({ units, run: run({ state: 'running' }) }), 'copying');
  assert.equal(stageOf({ units, run: run({ state: 'running', target: 'clean' }) }), 'erasing');
  assert.equal(stageOf({ units, run: run({ state: 'running', target: 'latest' }) }), 'busy');
  assert.equal(stageOf({ units, run: run({ target: 'latest' }) }), '', 'a failed update is not ours');
  assert.equal(stageOf({ units, run: run({ state: 'done' }) }), '');
});

test('a folder of the main one goes alone only when no library reads it there', () => {
  const film = { what: 'folder:Film', seen: '/media/Film', with: null };
  assert.equal(goesAlone(film, ['/dossiers/Film', '/media/Filmographies']), true);
  assert.equal(goesAlone(film, ['/media/Film']), false);
  assert.equal(goesAlone(film, ['/media/Film/Anciens']), false);
  assert.equal(goesAlone(film, ['/media']), false, 'read through the whole main folder');
  assert.equal(goesAlone(film, null), false, 'the libraries did not answer');
  assert.equal(goesAlone({ what: 'folder:Docs', with: null }, null), true);
  assert.equal(goesAlone({ what: 'folder:b', with: 'folder:a' }, []), false);
});

test('« Reprendre » asks again for the folder around', () => {
  assert.equal(around('D:/Bibliotheque'), 'D:/');
  assert.equal(around('D:/Kino/Films'), 'D:/Kino');
  assert.equal(around('/volume2/video'), '/volume2');
  assert.equal(around('/disque'), '/');
});

test('the time left is said once the speed is known', () => {
  const GB = 1e9;
  const first = { at: 0, done: 10 * GB };
  assert.equal(timeLeft(null, { done: 1, total: 2 }, 1e6), '');
  assert.equal(timeLeft(first, { done: 11 * GB, total: 100 * GB }, 10_000), '', 'too soon');
  assert.equal(timeLeft(first, { done: 10 * GB, total: 100 * GB }, 60_000), '', 'nothing copied meanwhile');
  assert.equal(timeLeft(first, { done: 16 * GB, total: 100 * GB }, 60_000), 'Encore 14 minutes environ');
  assert.equal(timeLeft(first, { done: 12 * GB, total: 200 * GB }, 60_000), 'Encore 1 h 34 environ');
  assert.equal(timeLeft(first, { done: 99 * GB, total: 100 * GB }, 60_000), 'Encore une minute environ');
});

test('why it stopped, with the file or the room, and that nothing is lost', () => {
  assert.match(reasonText(run({ room: { need: 290e9, free: 120e9 } })), /il faut 290 Go, il reste 120 Go/);
  assert.match(reasonText(run({ reason: 'taken' })), /D:\\Bibliotheque contient déjà/);
  assert.match(reasonText(run({ reason: 'taken', file: 'Film/a.mkv' })), /« Film\/a\.mkv » existe déjà/);
  assert.match(reasonText(run({ reason: 'unknown' })), /l’ordinateur s’est éteint/);
  for (const reason of ['room', 'taken', 'read', 'write', 'big', 'check', 'stopped', 'copy', 'start', 'prepare', 'unknown', null]) assert.match(reasonText(run({ reason })), /rien n’est perdu\.$/);
  assert.equal(shown('D:/a/b'), 'D:\\a\\b');
  assert.equal(percent({ done: 999, total: 1000 }), 99, 'never 100 before the end');
  assert.equal(percent(null), 0);
});
