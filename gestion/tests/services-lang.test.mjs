// What Kino's services say, shown in the interface's language (KinoI18n.heard): node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { serviceSentences } from './services-text.mjs';

await import('../../web/js/i18n.js');
for (const f of readdirSync(new URL('../i18n/', import.meta.url)).filter((x) => /^en-.*\.js$/.test(x))) await import(`../i18n/${f}`);
const I = globalThis.KinoI18n;

// Names of libraries and folders, the owner's data: they stay as they are.
const DATA = new Set(['Séries']);

test('every sentence a service sends has its English', () => {
  const all = serviceSentences().filter((s) => !DATA.has(s.text));
  assert.ok(all.length > 190, String(all.length));
  assert.deepEqual([...new Set(all.filter((s) => I.heard(s.text, 'en') === s.text).map((s) => `${s.file}: ${s.text}`))], []);
});

test('the values of a sentence are found again, the most precise sentence first', () => {
  assert.equal(I.heard('La clé OMDb fonctionne.', 'en'), 'The OMDb key works.');
  assert.equal(I.heard('Radarr a refusé l’opération (« Not allowed (x) »).', 'en'), 'Radarr refused the operation (“Not allowed (x)”).');
  assert.equal(I.heard('Cette catégorie ne contient pas de séries.', 'en'), 'This category doesn’t hold series.');
  assert.equal(I.heard('1080p · VF · 12 partageurs · 4,5 Go · saison complète', 'en'), '1080p · VF · 12 seeders · 4.5 GB · full season');
  assert.equal(I.heard('Dark · saison 1', 'en'), 'Dark · season 1');
});

test('nothing changes in French, nor for an unknown sentence', () => {
  assert.equal(I.heard('La clé OMDb fonctionne.', 'fr'), 'La clé OMDb fonctionne.');
  assert.equal(I.heard('Something else', 'en'), 'Something else');
  assert.equal(I.heard(undefined, 'en'), undefined);
});

test('in an answer, only the fields that hold sentences change, in a new object', () => {
  const data = { title: 'Mot de passe', reason: 'Mot de passe', list: [{ what: 'Télécharge les fichiers.', rejections: ['saison complète'] }], n: 2, none: null };
  const out = I.heardIn(data, 'en');
  assert.deepEqual(out, { title: 'Mot de passe', reason: 'Mot de passe', list: [{ what: 'Downloads the files.', rejections: ['full season'] }], n: 2, none: null });
  assert.equal(data.list[0].what, 'Télécharge les fichiers.');
  assert.equal(I.heardIn(data, 'fr'), data);
});
