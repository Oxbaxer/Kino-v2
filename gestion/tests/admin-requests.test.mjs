// Administration › Demandes: the sources panel is drawn whatever the number of seasons. With three or more, a drawing
// error once left « Recherche des sources… » on screen for ever, though the search had answered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const fill = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const KinoI18n = { locale: 'fr-FR', t: fill, n: (c, one, many, vars) => fill(c === 1 ? one : many, { n: c, ...vars }) };

/** The page of one pending series, opened on its sources, once every answer is in. */
async function opened(count) {
  const seasons = Array.from({ length: count }, (_, i) => i + 1);
  const request = { id: 'x', kind: 'tv', title: 'Une série', seasons: 'all', status: 'pending', category: 'series', requesters: [{ name: 'Sam' }], createdAt: '2026-01-01T00:00:00Z' };
  const asked = [];
  let section;
  const window = { KinoI18n, KinoAdmin: { register: (s) => { section = s; } } };
  window.KinoRequests = {
    available: async () => true,
    list: async () => [request],
    settings: async () => null,
    categories: async () => null,
    sources: async () => ({ seasons, seasonInfo: seasons.map((number) => ({ number, episodeCount: 0, episodeFileCount: 0 })), season: 1, sources: [] }),
    packs: async () => { asked.push('packs'); return { packs: [] }; },
    folders: async () => { throw new Error('none'); },
    paintAdminBadge: async () => {},
  };
  const document = { addEventListener() {} };
  new Function('window', 'document', read('admin/admin-ui.js'))(window, document);
  window.KinoAdmin.ui = window.KinoAdminUI;
  new Function('window', 'document', 'CSS', read('admin/requests.js'))(window, document, { escape: String });
  const view = { innerHTML: '', isConnected: true, querySelector: () => null, addEventListener() {} };
  await section.render(view, { ui: window.KinoAdminUI, arg: 'x', isCurrent: () => true });
  await new Promise((resolve) => setTimeout(resolve, 20));
  return { html: view.innerHTML, asked };
}

for (const count of [1, 2, 3, 12]) {
  test(`a series of ${count} season(s): the answer replaces the wait`, async () => {
    const { html, asked } = await opened(count);
    assert.doesNotMatch(html, /Recherche des sources/);
    assert.match(html, /Aucune source trouvée pour la saison 1/);
    assert.equal(/data-adm-action="skip-all"/.test(html), count >= 3);
    assert.deepEqual(asked, count >= 2 ? ['packs'] : []);
  });
}
