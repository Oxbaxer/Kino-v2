// Tests of the list of Administration › Téléchargements (admin/downloads-list.js): node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../web/js/i18n.js';
import '../admin/downloads-list.js';

const L = globalThis.KinoDownloadsList;
const line = (id, title, more = {}) => ({ id, title, group: null, release: title, state: 'downloading', done: false, stalled: false, problem: '', inQueue: false,
  progress: 50, size: 10e9, left: 5e9, speed: 0, upSpeed: 0, eta: null, ratio: 0, uploaded: 0, ...more });
const view = (more) => ({ sort: 'state', dir: 1, open: null, chosen: new Set(), closed: new Set(), busy: new Set(), ...more });

test('a line of a series says its season or its episode, whoever named it', () => {
  const part = (title) => L.partOf({ title, group: 'Dark' });
  assert.deepEqual(['Dark · saison 15', 'Dark S15', 'Dark · S01E02', 'Dark · saisons 1 à 3', 'Dark · season 4'].map(part),
    ['Saison 15', 'Saison 15', 'Saison 1 · Épisode 2', 'Saisons 1 à 3', 'Saison 4']);
  assert.equal(L.nameOf({ title: 'Dark S15', group: 'Dark' }), 'Dark · Saison 15');
  assert.equal(L.nameOf({ title: 'Dune (2021)', group: null }), 'Dune (2021)');
});

test('a series is one line adding up its own, even when its name is written another way', () => {
  const all = [line('a', 'American Dad! · saison 2', { group: 'American Dad!', speed: 4e6, eta: 600, inQueue: true }),
    line('b', 'American Dad S10', { group: 'American Dad', done: true, state: 'sharing', progress: 100, left: 0, uploaded: 20e9 }), line('c', 'Dune (2021)')];
  const series = L.entries(all).find((e) => e.items);
  assert.equal(series.label, 'American Dad!');
  assert.deepEqual([series.items.length, series.busy, series.size, series.progress, series.speed, series.eta, series.ratio], [2, 1, 20e9, 75, 4e6, 600, 1]);
  assert.equal(L.entries(all).length, 2);
  assert.equal(L.entries(all.slice(1)).every((e) => !e.items), true, 'alone, a series is an ordinary line');
});

test('by state: what is stuck first, what is shared last; figures sort both ways, seasons in number order', () => {
  const all = [line('s', 'Partagé', { done: true, state: 'sharing' }), line('p', 'Pause', { state: 'paused', size: 1e9 }), line('d', 'En cours', { size: 30e9 }), line('w', 'Bloqué', { state: 'waiting' })];
  const ids = (o) => L.entries(all, o).map((e) => e.id).join('');
  assert.equal(ids({}), 'wdps');
  assert.equal(ids({ sort: 'size', dir: -1 })[0], 'd');
  assert.equal(ids({ sort: 'size', dir: 1 })[0], 'p');
  const seasons = [10, 2, 1].map((x) => line(`n${x}`, `Dark · saison ${x}`, { group: 'Dark' }));
  assert.deepEqual(L.entries(seasons, { sort: 'name' })[0].items.map((d) => d.label), ['Saison 1', 'Saison 2', 'Saison 10']);
});

test('a series with seasons left to finish has their colour, even while others are being filed', () => {
  const all = [line('a', 'Dark · saison 1', { group: 'Dark', done: true, inQueue: true, state: 'sharing' }), line('b', 'Dark · saison 2', { group: 'Dark', state: 'paused' })];
  assert.deepEqual(L.stateOf(L.entries(all)[0]), ['En pause', 'off']);
});

test('the time left of a share is not shown as a time to finish', () => {
  const html = L.tableHTML([line('s', 'Film', { done: true, state: 'sharing', eta: 7200 })], view());
  assert.doesNotMatch(html, /2 h 00/);
});

test('a speed is typed in Mo/s or in Ko/s, empty for no limit', () => {
  assert.deepEqual([L.toSpeed('2.5', 'mo'), L.toSpeed('800', 'ko'), L.toSpeed('', 'ko')], [2.5e6, 8e5, 0]);
  assert.deepEqual([L.toSpeed('2', 'ko'), L.toSpeed('-1', 'mo'), L.toSpeed('99999', 'mo'), L.toSpeed('x', 'mo')], [null, null, null, null]);
  assert.deepEqual([L.fromSpeed(3e5, 'mo'), L.fromSpeed(300032, 'ko'), L.fromSpeed(2000896, 'mo'), L.fromSpeed(0, 'ko')], ['0.3', '300', '2', '']);
});

test('titles are escaped, and a file being filed in the library has no button to stop it', () => {
  const d = line('x', '<img src=x>', { done: true, inQueue: true, state: 'sharing' });
  const html = L.tableHTML([d], view()) + L.detailHTML(d);
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /data-dl="remove"/);
});
