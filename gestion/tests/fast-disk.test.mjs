// Tests of « Télécharger d'abord sur un disque rapide » (admin/fast-disk.js). node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../web/js/i18n.js';
import '../admin/move-disk.js';
import '../admin/fast-disk.js';

const { placeOf, cardHTML } = globalThis.KinoAdminFast;
const HOME = 'D:/Bibliotheque/Telechargements/en-cours';
const data = (path, state = 'done') => ({ units: [{ what: 'main', path: 'D:/Bibliotheque' }, { what: 'temp', path, home: HOME }], run: { state } });
const ui = { esc: String, badge: (x) => `[${x}]`, button: (b) => `(${b.action})`, card: (c) => c.body };

test('the option is on only when the files being downloaded have left their usual place', () => {
  assert.equal(placeOf(data(HOME)).on, false);
  assert.deepEqual(placeOf(data('C:/Kino-En-cours')), { on: true, path: 'C:/Kino-En-cours', home: HOME, copying: false });
  assert.equal(placeOf({ units: [{ what: 'main' }] }), null, 'an older service does not know it');
  assert.equal(placeOf(null), null);
});

test('the card offers what can be done now', () => {
  assert.equal(cardHTML(ui, null), '');
  assert.match(cardHTML(ui, placeOf(data(HOME))), /\[Désactivé\][\s\S]*\(fast-on\)/);
  assert.match(cardHTML(ui, placeOf(data('C:/Kino-En-cours'))), /\[Activé\] C:\\Kino-En-cours[\s\S]*\(fast-on\)\(fast-off\)/);
  assert.match(cardHTML(ui, placeOf(data('C:/Kino-En-cours', 'running'))), /\(fast-follow\)/);
});
