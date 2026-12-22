// Build each programme from the active profile's visible catalogue.
(function () {
  'use strict';
  const themes = [
    [tr('La ville en scène'), tr('Suis les silhouettes dans la foule. De la vitre au néon, le décor prend le premier rôle.'), 'playtime amelie blade82 drive akira'],
    [tr('Au seuil de l’inconnu'), tr('Un tunnel, une frontière, un vaisseau. Que reste-t-il de nos certitudes une fois le seuil franchi ?'), 'chihiro arrival stalker'],
    [tr('Les mots retenus'), tr('Un regard, une voix, un silence. Écoute ce que les personnages ne disent pas.'), 'mood portrait her moonlight paris'],
    [tr('Des vies parallèles'), tr('Quand une autre vie devient possible, où commence le vertige ?'), 'amelie mulholland parasite her']
  ];

  function build(pool, seen, week) {
    const films = pool.filter(t => t.kind === 'film' && !t.demo);
    const directors = [...new Set(films.map(t => t.by).filter(Boolean))].map(name => ({
      name, director: true,
      line: name === 'Denis Villeneuve' ? tr('Observe la place des silhouettes face à l’immensité, puis la façon dont le son donne vie aux paysages.') : tr('Retrouve les films de ta collection dans l’ordre de leur sortie.'),
      items: films.filter(t => t.by === name).sort((a,b) => a.year - b.year)
    }));
    const cycles = themes.map(([name,line,ids]) => ({
      name, line, items: ids.split(' ').map(id => films.find(t => t.id === id)).filter(Boolean)
    })).filter(p => p.items.length > 1);
    const offset = week % (cycles.length || 1);
    const watched = new Set(seen);
    return [...directors,...cycles.slice(offset),...cycles.slice(0,offset)]
      .filter(p => p.items.length > 1).map(p => ({
        ...p, count: p.items.filter(t => watched.has(t.id)).length,
        next: p.items.find(t => !watched.has(t.id))
      })).sort((a,b) => Number(!a.next) - Number(!b.next));
  }
  if (typeof window === 'undefined') { module.exports = {build}; return; }

  const {esc,backdrop} = window.KinoArt;
  function mount(view, pool) {
    const root = view.querySelector('.programme');
    const seen = new Set([...pool.filter(t => window.KinoFilm.isSeen(t.id)).map(t => t.id),
      ...window.KinoJournal.entries().map(e => e.id)]);
    const week = Math.floor((Date.now() + 3 * 86400000) / 604800000);
    const all = build(pool, seen, week);
    if (!all.length) { root.remove(); return; }
    const key = 'kino2.programme';
    const last = window.KinoStore.read(key, () => ({}));
    const active = all.find(p => p.name === last.name && last.week === week && p.next)
      || all.find(p => p.next && p.count) || all[0];
    root.innerHTML = `<h2 class="shelf-title">${tr('Rétrospectives et cycles')}</h2>
      <div class="programme-options">${all.map(p => `<button class="filter" type="button" data-focus>${esc(p.name)}</button>`).join('')}</div>
      <div class="programme-body" aria-live="polite"></div>`;
    const buttons = [...root.querySelectorAll('button')];
    const body = root.querySelector('.programme-body');
    function show(p) {
      buttons.forEach((b,i) => b.setAttribute('aria-pressed',String(all[i] === p)));
      const film = p.next || p.items[0];
      body.innerHTML = `<div class="programme-cover">
        <img alt="" loading="lazy" src="${backdrop(film)}">
        <div><small>${p.director ? tr('Rétrospective') : tr('Cycle')} · ${tr('{count} / {length} vus',{count:p.count,length:p.items.length})}</small>
        <h3>${esc(p.name)}</h3><p>${esc(p.line)}</p>
        <a data-focus href="#/titre/${film.id}">${!p.next ? tr('Revoir') : p.count ? tr('Poursuivre avec') : tr('Commencer par')} ${esc(film.title)}&nbsp;→</a></div>
        </div><ol>${p.items.map(t => `<li><a data-focus href="#/titre/${t.id}" ${p.next === t ? 'aria-current="step"' : ''}>
          <span>${t.year}</span><strong>${esc(t.title)}</strong><small>${seen.has(t.id) ? tr('Vu ✓') : t.mins+' min'}</small></a></li>`).join('')}</ol>`;
    }
    buttons.forEach((b,i) => b.onclick = () => {
      show(all[i]);
      window.KinoStore.write(key,{name:all[i].name,week});
    });
    show(active);
  }
  window.KinoProgramme = {mount};
})();
