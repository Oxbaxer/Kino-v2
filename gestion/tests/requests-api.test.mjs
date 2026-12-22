// The requests client (gestion/requests.js) publishes every function its header announces.
// A function written but left out of window.KinoRequests broke « Par plateforme » once (« platforms is not a function »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../requests.js', import.meta.url), 'utf8');

/** The names inside the first « { … } » after a marker. */
function namesAfter(marker) {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `${marker} is in requests.js`);
  const open = source.indexOf('{', start);
  const close = source.indexOf('}', open);
  return source.slice(open + 1, close).replace(/\/\/ ?/g, '').split(/[\s,]+/).map((w) => w.replace(/\(.*$/, '')).filter(Boolean);
}

test('every function announced in the header is published', () => {
  const announced = namesAfter('// API: window.KinoRequests =');
  const published = new Set(namesAfter('window.KinoRequests = {\n'));
  const missing = announced.filter((name) => !published.has(name));
  assert.deepEqual(missing, []);
  assert.ok(announced.includes('platforms') && announced.includes('discover'));
});

test('downloads turned on without a TMDb key: running, but no requests yet', async () => {
  const answer = (reply) => {
    const window = { KinoStore: { isServer: () => true }, KinoServer: { current: () => null }, KinoI18n: { t: (s) => s, n: (c, a, b) => (c === 1 ? a : b) }, addEventListener() {} };
    new Function('window', 'fetch', 'document', 'setInterval', source)(window, reply, { addEventListener() {} }, () => 0);
    return window.KinoRequests;
  };
  const noKey = answer(async () => ({ json: async () => ({ ok: true, data: { tmdb: false } }) }));
  assert.deepEqual([await noKey.running(), await noKey.available()], [true, false]);
  const off = answer(async () => ({ json: async () => { throw new Error('502'); } }));
  assert.deepEqual([await off.running(), await off.available()], [false, false]);
});
