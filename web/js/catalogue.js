// Kino v2 mockup: what can be asked for (titles not in the library yet) and the requests made, kept on this device.
// A request moves on by itself so the page can be watched living: asked → accepted → downloading → available.
// API: window.KinoCatalogue = { titles, byId, trending, genres, platforms, platform(key), onPlatform(list, kind, sort), requests(), request(id), ask(id, seasons), cancel(id),
//   stateOf(request, now), STATES }
(function () {
  'use strict';

  const C = (id, title, year, by, genres, palette, motif, line, extra = {}) =>
    ({ id, title, year, by, genres, palette, motif, line, kind: 'film', ...extra });

  const ALL_AGES = new Set(['c-heron', 'c-perfectdays']);
  const titles = [
    C('c-perfectdays', 'Perfect Days', 2023, 'Wim Wenders', ['Drame'], ['#3d6d8a', '#e9dcc0', '#13222c'], 'horizon',
      'Hirayama nettoie les toilettes de Tokyo et collectionne les instants : un arbre, une cassette, une ombre.'),
    C('c-pastlives', 'Past Lives', 2023, 'Celine Song', ['Romance', 'Drame'], ['#c96f53', '#f3e3cf', '#2a1d1a'], 'orbit',
      'Deux amis d’enfance se retrouvent à New York, vingt ans et un continent plus tard.'),
    C('c-anatomie', 'Anatomie d’une chute', 2023, 'Justine Triet', ['Drame', 'Thriller'], ['#9fb3bd', '#f2f0ea', '#1b2328'], 'stairs',
      'Un homme meurt au pied de son chalet. Sa femme est la seule suspecte, leur fils le seul témoin.'),
    C('c-heron', 'Le Garçon et le Héron', 2023, 'Hayao Miyazaki', ['Animation', 'Fantastique'], ['#4f8a6b', '#f1e6c8', '#16241c'], 'bath',
      'Un garçon endeuillé suit un héron qui parle vers un monde où les vivants et les morts se croisent.'),
    C('c-aftersun', 'Aftersun', 2022, 'Charlotte Wells', ['Drame'], ['#3aa3b5', '#f5d9a8', '#0e2a30'], 'sun',
      'Une fille revoit les vacances turques passées avec son père, à onze ans, à travers une vieille caméra.'),
    C('c-decision', 'Decision to Leave', 2022, 'Park Chan-wook', ['Thriller', 'Romance'], ['#2e6e62', '#d8e6d2', '#0b1a17'], 'dune',
      'Un inspecteur insomniaque tombe sous le charme de la veuve qu’il soupçonne.'),
    C('c-regne', 'Le Règne animal', 2023, 'Thomas Cailley', ['Fantastique', 'Aventure'], ['#5d7a2a', '#e8dfb5', '#1a2410'], 'dots',
      'Des humains se transforment en animaux. Un père cherche sa femme dans les forêts des Landes.'),
    C('c-ghost', 'Ghost in the Shell', 1995, 'Mamoru Oshii', ['Animation', 'Science-fiction'], ['#2b7d86', '#e5f2ef', '#071618'], 'grid',
      'En 2029, une cyborg traque un pirate capable de voler l’âme de ceux qu’il infiltre.'),
    C('c-andor', 'Andor', 2022, 'Tony Gilroy', ['Science-fiction', 'Drame'], ['#a2552c', '#ead6bd', '#1d120c'], 'stripes',
      'Un voleur sans cause devient, pas à pas, l’un des premiers rebelles.', { kind: 'serie', seasons: 2 }),
    C('c-slowhorses', 'Slow Horses', 2022, 'Will Smith', ['Thriller', 'Comédie'], ['#58606a', '#e6e2d6', '#15181c'], 'stairs',
      'Les espions recalés du MI5 croupissent dans un bureau miteux. Jusqu’à ce qu’une affaire tombe.', { kind: 'serie', seasons: 4 }),
    C('c-blueeye', 'Blue Eye Samurai', 2023, 'Michael Green', ['Animation', 'Aventure'], ['#2d5a9e', '#f0e0c8', '#0a1428'], 'rings',
      'Dans le Japon d’Edo, une épéiste aux yeux bleus cherche les quatre hommes qui ont fait d’elle ce qu’elle est.',
      { kind: 'serie', seasons: 1 }),
    C('c-twinpeaks', 'Twin Peaks', 1990, 'David Lynch', ['Mystère', 'Drame'], ['#7a1f2b', '#e8d3b0', '#1a0a0d'], 'arch',
      'Le corps de Laura Palmer est retrouvé au bord du lac. L’agent Cooper arrive en ville.', { kind: 'serie', seasons: 3 }),
  ].map((t) => (ALL_AGES.has(t.id) ? { ...t, age: 'tous' } : t));

  const byId = (id) => titles.find((t) => t.id === id) || null;
  const trending = ['c-anatomie', 'c-andor', 'c-perfectdays', 'c-heron', 'c-slowhorses', 'c-pastlives', 'c-blueeye', 'c-aftersun'].map(byId);
  const genres = [...new Set(titles.flatMap((t) => t.genres))].sort((a, b) => a.localeCompare(b, 'fr'));

  // ---------- Platforms (demo: which title is where is invented) ----------
  const platforms = [
    { key: 'netflix', name: 'Netflix', ids: ['c-blueeye', 'c-decision', 'c-pastlives', 'c-heron'] },
    { key: 'prime', name: 'Prime Video', ids: ['c-twinpeaks', 'c-aftersun', 'c-regne'] },
    { key: 'disney', name: 'Disney+', ids: ['c-andor', 'c-heron'] },
    { key: 'apple', name: 'Apple TV+', ids: ['c-slowhorses', 'c-perfectdays'] },
    { key: 'canal', name: 'Canal+', ids: ['c-anatomie', 'c-regne', 'c-decision', 'c-ghost'] },
    { key: 'arte', name: 'Arte', ids: ['c-perfectdays', 'c-aftersun', 'c-twinpeaks'] },
  ].map((p) => ({ ...p, titles: p.ids.map(byId) }));
  const platform = (key) => platforms.find((p) => p.key === key) || null;

  /** A platform's titles for a kind ('all' | 'film' | 'serie') in an order ('popular' | 'newest' | 'oldest'). Pure. */
  function onPlatform(list, kind, sort) {
    const kept = list.filter((t) => kind === 'all' || t.kind === kind);
    if (sort === 'newest') return [...kept].sort((a, b) => b.year - a.year);
    if (sort === 'oldest') return [...kept].sort((a, b) => a.year - b.year);
    return kept;
  }

  // ---------- Requests ----------
  const KEY = 'kino2.requests';
  const STATES = {
    asked: tr('Demandé'),
    accepted: tr('Accepté'),
    downloading: tr('En téléchargement'),
    available: tr('Disponible'),
    refused: tr('Refusé'),
  };
  // A demo request moves on by itself: accepted after 5 s, downloaded from 9 s to 39 s.
  const ACCEPT_MS = 5000, START_MS = 9000, DOWNLOAD_MS = 30000;

  /** Where a request stands at time `now`; `fixed` requests keep their state. Pure, so it can be tested. */
  function stateOf(r, now) {
    if (r.fixed) return { state: r.fixed, progress: r.fixed === 'available' ? 1 : r.progress || 0 };
    const t = now - r.at;
    if (t < ACCEPT_MS) return { state: 'asked', progress: 0 };
    if (t < START_MS) return { state: 'accepted', progress: 0 };
    if (t < START_MS + DOWNLOAD_MS) return { state: 'downloading', progress: (t - START_MS) / DOWNLOAD_MS, leftMs: START_MS + DOWNLOAD_MS - t };
    return { state: 'available', progress: 1 };
  }

  const seed = () => [
    { id: 'c-twinpeaks', seasons: 'all', at: Date.now() - 86400000 * 3, fixed: 'available' },
    { id: 'c-ghost', at: Date.now() - 86400000, fixed: 'downloading', progress: 0.64 },
    { id: 'c-regne', at: Date.now() - 86400000 * 5, fixed: 'refused', reason: 'Pas encore sorti en France : il sera proposé à sa sortie.' },
  ];
  // The owner's profile starts with three demo requests, the others with none.
  const load = () => window.KinoStore.read(KEY, (p) => (p === window.KinoStore.OWNER ? seed() : []));
  let list = load();
  addEventListener('kino:profile', () => { list = load(); });
  const save = () => window.KinoStore.write(KEY, list);

  const requests = () => [...list].sort((a, b) => b.at - a.at);
  const request = (id) => list.find((r) => r.id === id) || null;
  function ask(id, seasons) {
    list = [...list.filter((r) => r.id !== id), { id, seasons: seasons || null, at: Date.now() }];
    save();
    dispatchEvent(new CustomEvent('kino:requests'));
  }
  function cancel(id) {
    list = list.filter((r) => r.id !== id);
    save();
    dispatchEvent(new CustomEvent('kino:requests'));
  }

  window.KinoCatalogue = { titles, byId, trending, genres, platforms, platform, onPlatform, requests, request, ask, cancel, stateOf, STATES };
})();
