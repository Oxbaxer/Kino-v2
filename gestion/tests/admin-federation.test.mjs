// Administration › Fédération, the part without a page: node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
await import('../../web/js/i18n.js');
await import('../admin/federation.js');
const F = globalThis.KinoAdminFederation;
const LIBS = [{ id: 'a', name: 'Films' }, { id: 'b', name: 'Séries' }];

test('a federation says plainly whether something is lent', () => {
  const g = (more) => F.stateOf({ state: 'in', paused: false, libraries: ['a'], ...more }).text;
  assert.deepEqual([g(), g({ paused: true }), g({ libraries: [] }), g({ state: 'waiting' }), g({ state: 'out' }), g({ state: 'closed' })],
    ['Tu partages', 'Partage coupé', 'Tu ne partages rien', 'En attente d’une réponse', 'Ton Kino n’en fait plus partie', 'Fermée par son créateur']);
  assert.equal(F.lent({ libraries: ['b', 'gone'] }, LIBS), 'Séries');
  assert.equal(F.lent({ libraries: [] }, null), 'rien pour l’instant');
});

test('a member is only called reachable when it answered lately', () => {
  const m = (more) => F.memberState({ host: 'sam.org', seen: null, ...more }, 10_000_000).text;
  assert.deepEqual([m({ me: true }), m({ blocked: true, seen: 9_999_999 }), m({ host: '' }), m({ silent: true, seen: 1 }), m({ seen: 9_999_999 }), m({ seen: 1 }), m()],
    ['Ton Kino', 'Bloqué', 'Peut regarder, pas prêter', 'Ne répond pas', 'Joignable', 'Pas encore vérifié', 'Pas encore vérifié']);
});

test('what a member lends is counted in words', () => {
  assert.deepEqual([F.received({ titles: 1 }), F.received({ titles: 40 }), F.received({ titles: 0 }), F.received({ me: true, titles: 3 })], ['1 titre prêté', '40 titres prêtés', '', '']);
});
