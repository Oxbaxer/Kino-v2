// The real catalogue (services/federation) with many Kinos: node catalogue.mjs [Kinos] [titles each]. Nothing else is needed.
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCatalog } from '../../services/federation/catalog.mjs';
import { createReaders } from '../../services/federation/readers.mjs';
const KINOS = Number(process.argv[2]) || 100, TITLES = Number(process.argv[3]) || 2000, WORKS = 40_000, LIB = 'a'.repeat(32), NOW = Date.now();
const dir = mkdtempSync(join(tmpdir(), 'kino-scale-')), file = join(dir, 'catalog.db');
const words = 'nuit jour ville mer route ombre maison train soleil hiver lettre voyage silence jardin enfant étoile'.split(' '), word = (n) => words[n % words.length];
const hex = (n) => n.toString(16).padStart(32, '0'), genres = ['Drame', 'Comédie', 'Action', 'Animation', 'Thriller'], marks = ['FR-U', 'FR-12', 'FR-16', ''];
const title = (k, i) => {
  const w = 1 + Math.floor(WORKS * Math.random() ** 2), serie = w % 5 === 0;
  return { id: hex(k * 1e6 + i), kind: serie ? 'serie' : 'film', title: `${word(w)} ${word(w * 7 + 3)} ${w}`, original: '', year: 1930 + w % 97, line: 'Un résumé de film de longueur habituelle, pour que la taille soit honnête. '.repeat(5), genres: [genres[w % 5]], by: `${word(w * 3)} ${word(w * 5)}`,
    cast: Array.from({ length: 8 }, (_, a) => `${word(w + a)} ${word(w * a)}`), cert: marks[w % 4], mins: 60 + w % 100, added: NOW - Math.floor(Math.random() * 1e10), tmdb: String(w), imdb: '', width: 1920, range: '', audio: ['fra'], subs: [], colour: '#335577', poster: 'p', back: 'b',
    seasons: serie ? [[1, Array.from({ length: 20 }, (_, e) => [e + 1, `Épisode ${e + 1}`, 42])]] : [] };
};
const me = createCatalog(file);
me.hold(Array.from({ length: 1000 }, (_, i) => ({ lib: LIB, title: title(0, i) })));
let t = performance.now();
const links = [];
let worst = 0;
for (let k = 1; k <= KINOS; k++) {
  const all = Array.from({ length: TITLES }, (_, i) => title(k, i));
  links.push({ kino: `kino${k}`, fed: 'f', name: `Chez ${k}`, silent: k % 10 === 0 });
  for (let from = 0; from < TITLES; from += 200) { const b = performance.now(); me.keepPage(`kino${k}`, 'f', { token: 't', from, to: from + 200, titles: all.slice(from, from + 200), gone: [], more: from + 200 < TITLES }, NOW); worst = Math.max(worst, performance.now() - b); }
}
console.log(`${KINOS} Kinos, ${KINOS * TITLES} copies received in ${((performance.now() - t) / 1000).toFixed(1)} s; the longest wait for a page ${worst.toFixed(0)} ms; file ${(statSync(file).size / 1e6).toFixed(0)} MB`);
const readers = createReaders({ kinoUrl: '', hub: { links: () => links, opened: () => true }, catalog: me, get: async () => Response.json({ Id: 'x', Policy: { MaxParentalRating: 16 } }) });
const go = (at, q = '') => readers.route({ headers: { 'x-kino-token': 'x'.repeat(20) }, socket: {} }, at.split('/').filter(Boolean), new URLSearchParams(q));
await go('');
for (const [name, at, q] of [['home page', 'recent'], ['films, newest', 'titles', 'kind=film'], ['films, second page', 'titles', 'kind=film&from=60'], ['films by title, one genre', 'titles', 'kind=film&sort=title&genre=Animation'], ['search « voy »', 'titles', 'q=voy'], ['search « e »', 'titles', 'q=e']]) {
  t = performance.now(); const first = await go(at, q), once = performance.now() - t;
  t = performance.now(); await go(at, q);
  console.log(`${name}: ${once.toFixed(0)} ms, then ${(performance.now() - t).toFixed(0)} ms; ${first.items.length} shown${first.total ? ` of ${first.total}` : ''}`);
}
t = performance.now(); me.forget('kino50', 'f'); console.log(`one Kino leaves: ${(performance.now() - t).toFixed(0)} ms`);
console.log(`memory ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`);
me.close(); rmSync(dir, { recursive: true, force: true });
