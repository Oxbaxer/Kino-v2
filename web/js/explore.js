// Editorial selections for the demo. Only show a cycle when every film is available to this viewer.
(function () {
  'use strict';
  const cycles = [
    ['langages', tr('Les mots et le pouvoir'), tr('Dans Premier Contact, une linguiste tente de comprendre une langue inconnue. Dans Dune, la voix devient une arme. Chez Denis Villeneuve, qui maîtrise les mots peut changer le destin d’un monde.'), ['arrival','dune']],
    ['regards', tr('Ce que disent les silences'), tr('Regarde les gestes, les couleurs et les cadres. De Hong Kong à la Bretagne, deux histoires d’amour se racontent à travers des regards.'), ['mood','portrait']],
    ['villes', tr('La ville en mouvement'), tr('Suis les silhouettes dans le Paris de Jacques Tati, puis les détours d’Amélie à Montmartre. Deux façons de transformer la rue en terrain de jeu.'), ['playtime','amelie']],
    ['machine', tr('Un cœur dans la machine'), tr('Une voix sans corps, un corps aux souvenirs incertains. Her et Blade Runner 2049 posent la même question. À quoi reconnaît-on un sentiment humain ?'), ['her','bladerunner']],
    ['routes', tr('Les solitaires de la route'), tr('Du désert texan aux nuits de Los Angeles, la route offre à deux hommes taciturnes un refuge et une chance de renouer avec les autres.'), ['paris','drive']],
    ['japon', tr('Métamorphoses du Japon'), tr('Du tumulte de Néo-Tokyo aux bains des esprits, deux visions animées du passage à l’âge adulte et de la transformation des corps.'), ['akira','chihiro']]
  ];
  const modes = new Map([['cycles',tr('Cycles')],['sagas',tr('Sagas et collections')],['disques',tr('Éditions et bonus')],['acteurs',tr('Interprètes')],['auteurs',tr('Cinéastes')],['epoques',tr('Décennies')],['genres',tr('Genres')]]);
  function groups(pool, mode) {
    if (!modes.has(mode)) return [];
    if (mode === 'sagas' || mode === 'acteurs') return window.KinoCollection.groups(pool,mode);
    const films = pool.filter(t => t.kind === 'film');
    if (mode === 'cycles') {
      const library = new Map(films.map(t => [t.id,t]));
      return cycles.filter(c => c[3].every(id => library.has(id))).map(([key,title,note,ids]) =>
        ({key,title,note,items:ids.map(id => library.get(id))}));
    }
    const index = new Map();
    for (const t of films) {
      const keys = mode === 'auteurs' ? [t.by] : mode === 'epoques' ? [String(Math.floor(t.year / 10)*10)] : t.genres;
      for (const key of new Set(keys)) {
        if (!key) continue;
        if (!index.has(key)) index.set(key,{key,title:mode === 'epoques' ? tr('Années {key}',{key}) : key,items:[]});
        index.get(key).items.push(t);
      }
    }
    for (const g of index.values()) g.items.sort((a,b) => a.year-b.year);
    return [...index.values()].sort((a,b) => mode === 'epoques' ? b.key-a.key :
      (mode === 'auteurs' ? b.items.length-a.items.length : 0) || a.title.localeCompare(b.title,'fr'));
  }
  const find = (pool,mode,key) => groups(pool,mode).find(g => g.key === key);
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  function search(pool, query) {
    const q = fold(query);
    if (!q) return pool.slice(0,6);
    const words = q.split(' ');
    return pool.filter(t => {
      const people = typeof window === 'undefined' ? [] : window.KinoCollection.credits(t.id).map(([name])=>name);
      const all = fold([t.title,t.by,t.year,...t.genres,...people].join(' '));
      return words.every(w => all.includes(w));
    }).sort((a,b) => Number(fold(b.title).startsWith(q))-Number(fold(a.title).startsWith(q)));
  }
  if (typeof window === 'undefined') { module.exports = {groups,find,search}; return; }

  const available = () => window.KinoData.titles.filter(window.KinoRights.allowed);
  const {esc,poster,backdrop} = window.KinoArt;
  const url = (mode,key) => '#/explorer/' + mode + (key ? '/' + encodeURIComponent(key) : '');
  const count = items => items.length + (items.length === 1 ? ' film' : ' films');
  const runtime = items => {
    const m = items.reduce((sum,t) => sum + t.mins, 0);
    return tr('{x} h {x2}',{x:Math.floor(m/60),x2:String(m%60).padStart(2,'0')});
  };
  function tile(g,mode) {
    const [a,b] = g.items;
    const art = g.items.slice(0,3).reverse().map(t => `<img src="${poster(t)}" loading="lazy" alt="">`).join('');
    return `<a data-focus class="cycle-tile" href="${url(mode,g.key)}" style="--wash:${a.palette[0]}">
      <span class="cycle-art" aria-hidden="true">${art}</span>
      <span class="cycle-text"><strong>${esc(g.title)}</strong><small>${mode === 'cycles' ? esc(a.title + ' · ' + b.title) : count(g.items)}</small></span></a>`;
  }
  function preview() {
    const picks = groups(available(),'cycles').slice(0,3);
    if (!picks.length) return '';
    return `<section class="cycles-preview"><div class="cycles-heading"><h2 class="shelf-title">${tr('Doubles séances')}</h2>
      <a class="explore-all" data-focus href="#/explorer">${tr('Explorer tout')} →</a></div>
      <div class="cycles-grid">${picks.map(g => tile(g,'cycles')).join('')}</div></section>`;
  }
  function page(requested,key) {
    const pool = available();
    const mode = modes.has(requested) ? requested : (groups(pool,'cycles').length ? 'cycles' : 'epoques');
    const list = groups(pool,mode);
    const group = key && list.find(g => g.key === key);
    const nav = [...modes].map(([id,label]) => `<a data-focus href="${url(id)}" ${id === mode ? 'aria-current="page"' : ''}>${label}</a>`).join('');
    if (mode === 'disques') return window.KinoDisc.shelf(pool,nav);
    if (!group) return {
      ambient:list[0]?.items[0],
      html:`<header class="page-head explore-head"><h1 class="page-title">${tr('Explorer')}</h1>
        <nav class="explore-modes" aria-label="${tr('Explorer les films')}">${nav}</nav>
        ${mode === 'cycles' ? '<p>'+tr('Deux films à voir ensemble, ou à ton rythme.')+'</p>' : ''}
        ${!list.length || key ? '<p>'+tr('Cette sélection est indisponible pour ce profil. Essaie une autre rubrique.')+'</p>' : ''}</header>
        <div class="cycles-grid explore-index">${list.map(g => tile(g,mode)).join('')}</div>`
    };
    if (mode === 'sagas' || mode === 'acteurs') return window.KinoDisc.program(group,mode);
    const first = group.items[0];
    const intro = group.note ? `<p class="cycle-note">${esc(group.note)}</p>` : '';
    const by = mode === 'auteurs';
    return {ambient:first,mount:by ? window.KinoPerson.mount : undefined,html:`<section class="${group.note ? 'double-bill' : 'film-group'}"><header class="page-head library-head cycle-head">
      <div class="cycle-background" style="background-image:url('${backdrop(first)}')"></div>
      <a data-focus class="explore-all" href="${url(mode)}">‹ ${modes.get(mode)}</a>
      <h1 class="page-title">${esc(group.title)}</h1>${intro}
      <p class="cycle-meta">${count(group.items)} · ${runtime(group.items)}${group.items.length > 1 && !group.note ? ' · '+tr('Du plus ancien au plus récent') : ''}</p>${by ? window.KinoPerson.card(group.key) : ''}
      </header><ul class="grid cycle-films" role="list">${group.items.map(t => window.KinoViews.card(t, true)).join('')}</ul></section>`};
  }
  window.KinoExplore = {page,preview,search,url};
})();
