// Kino v2 mockup: « Journal », what the profile in use has watched, month by month: a few plain figures for the
// year, the wall of the year's posters, and each film with its date, stars and a word. Marking a film « Vu » adds it
// here with today's date (film.js). Kept per profile (store.js, kino2.journal); the owner starts with a demo journal.
// The film page recalls the latest entry (noteFor).
// API: window.KinoJournal = { entries(), add(id), removeToday(id), seedIds(), byMonth(list), stats(list, byId), noteFor(t), page(), iso(date) }
(function () {
  'use strict';

  const S = window.KinoStore;
  const { esc, poster } = window.KinoArt;
  const SAVE_MS = 400;
  const MONTHS = [tr('janvier'), tr('février'), tr('mars'), tr('avril'), tr('mai'), tr('juin'), tr('juillet'), tr('août'), tr('septembre'), tr('octobre'), tr('novembre'), tr('décembre')];
  const DAYS = [tr('dim.'), tr('lun.'), tr('mar.'), tr('mer.'), tr('jeu.'), tr('ven.'), tr('sam.')];

  // The owner's demo journal: [title, days ago, stars, a word].
  const SEED = [
    ['parasite', 3, 5, tr('La scène de l’escalier sous la pluie.')], ['her', 9, 4, ''],
    ['stalker', 16, 5, tr('Lent, et pourtant je n’ai pas vu le temps passer.')], ['drive', 24, 3, ''],
    ['moonlight', 33, 5, ''], ['arrival', 41, 4, tr('Revu pour la musique.')], ['akira', 52, 4, ''],
    ['portrait', 63, 5, ''], ['playtime', 75, 4, ''], ['dune', 88, 4, ''], ['amelie', 101, 3, ''],
    ['mulholland', 118, 5, tr('Toujours pas compris. Parfait.')], ['paris', 140, 4, ''], ['chihiro', 161, 5, ''],
  ];

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => iso(new Date());
  const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
  const parse = (date) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d); };

  const seed = (p) => (p === S.OWNER ? SEED.map(([id, ago, stars, note]) => ({ id, date: daysAgo(ago), stars, note })) : []);
  const seedIds = () => SEED.map(([id]) => id);
  // On a real server the journal lives there (live-journal.js), shared with Kino v1 and every device.
  const shared = () => window.KinoLive?.journal;
  const entries = () => shared()?.entries() ?? S.read('kino2.journal', seed);
  const save = (list) => (shared() ? shared().save(list) : S.write('kino2.journal', list));
  const keyOf = (e) => e.key || `${e.id}@${e.date}`;
  const WHERE = { kino: tr('Sur Kino'), disc: tr('Blu-ray ou DVD'), cinema: tr('Au cinéma'), other: tr('Ailleurs') };

  /** The title of an entry; one that left the library is drawn from what the entry remembers. */
  function titleOf(e) {
    const t = window.KinoData.byId(e.id);
    if (t || !e.title) return t;
    return { id: '', gone: true, title: e.title, year: e.year, by: e.by, mins: e.mins, kind: 'film', genres: [], line: '', palette: ['#3f4757', '#d8d3c4', '#14161d'], motif: 'horizon' };
  }

  /** Adds `id` watched today (once a day). */
  function add(id) {
    const list = entries();
    if (list.some((e) => e.id === id && e.date === today())) return;
    save([{ id, date: today(), stars: 0, note: '' }, ...list]);
  }
  /** Takes back today's entry of `id` (« Vu » pressed by mistake); older ones are history and stay. */
  const removeToday = (id) => save(entries().filter((e) => !(e.id === id && e.date === today())));

  function change(key, patch) {
    save(entries().map((e) => (keyOf(e) === key ? { ...e, ...patch } : e)));
  }

  /** Newest first, grouped by month: [{ key: '2026-12', label: 'Décembre 2026', items }]. Pure. */
  function byMonth(list) {
    const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
    const groups = [];
    for (const e of sorted) {
      const key = e.date.slice(0, 7);
      if (groups.at(-1)?.key !== key) {
        const [y, m] = key.split('-').map(Number);
        const name = MONTHS[m - 1];
        groups.push({ key, label: `${name[0].toUpperCase()}${name.slice(1)} ${y}`, items: [] });
      }
      groups.at(-1).items.push(e);
    }
    return groups;
  }

  const mostOf = (values) => {
    const n = new Map();
    values.forEach((v) => n.set(v, (n.get(v) || 0) + 1));
    const [best, count] = [...n].sort((a, b) => b[1] - a[1])[0] || [];
    return count >= 2 ? best : null;
  };

  /** The year's figures: films, minutes, the director and the genre seen most (null under twice). Pure. */
  function stats(list, byId) {
    const films = list.map((e) => byId(e.id, e)).filter(Boolean);
    return {
      count: films.length,
      minutes: films.reduce((s, t) => s + (t.kind === 'serie' ? 0 : t.mins), 0),
      director: mostOf(films.map((t) => t.by)),
      genre: mostOf(films.flatMap((t) => t.genres.filter((g) => g !== 'Série'))),
    };
  }

  const hours = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : tr('{m} min',{m}));

  function starsHTML(e, t) {
    return `<div class="stars" role="group" aria-label="${tr('Ta note pour {title}',{title:esc(t.title)})}">${[1, 2, 3, 4, 5].map((n) =>
      `<button type="button" data-star="${n}" data-focus aria-pressed="${e.stars === n}" aria-label="${trn(n,'{n} étoile','{n} étoiles')}" ${n <= e.stars ? 'data-on' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg></button>`).join('')}</div>`;
  }

  function entryHTML(e, t, i) {
    const d = parse(e.date);
    const link = (attrs, inside) => (t.gone ? `<span ${attrs}>${inside}</span>` : `<a href="#/titre/${t.id}" ${attrs}>${inside}</a>`);
    const art = `<img src="${poster(t)}" alt="" width="400" height="600" loading="lazy" decoding="async">`;
    return `<li class="entry glass" data-entry="${esc(keyOf(e))}" style="--i:${i}">
      <time class="entry-day" datetime="${e.date}"><b>${d.getDate()}</b><span>${DAYS[d.getDay()]}</span></time>
      ${link(`class="entry-poster" ${t.gone ? '' : 'data-focus'} aria-label="${esc(t.title)}"`, art)}
      <div class="entry-body">
        <h3 class="entry-title">${link('tabindex="-1"', esc(t.title))}</h3>
        <p class="entry-meta">${[t.year, esc(t.by), t.kind !== 'serie' && t.mins && hours(t.mins), e.where && e.where !== 'kino' && WHERE[e.where], t.gone && tr('Plus dans ta bibliothèque')].filter(Boolean).join(' · ')}</p>
        ${starsHTML(e, t)}
        <textarea class="entry-note" data-focus rows="1" maxlength="1000" placeholder="${tr('Un mot sur ce film…')}" aria-label="${tr('Un mot sur {title}',{title:esc(t.title)})}">${esc(e.note)}</textarea>
        <details class="entry-more"><summary data-focus>${tr('Modifier')}</summary><div>
          <label>${tr('Vu le')}<input type="date" data-edit="date" data-focus required max="${today()}" value="${e.date}"></label>
          <label>${tr('Où')}<select data-edit="where" data-focus>${Object.entries(WHERE).map(([k, l]) => `<option value="${k}" ${k === (e.where || 'kino') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <button class="btn glass" type="button" data-remove data-focus>${tr('Retirer du journal')}</button></div></details>
      </div></li>`;
  }

  /** For the film page: when it was last seen, its stars and word, linked to the journal; '' when never seen. */
  function noteFor(t) {
    const mine = entries().filter((e) => e.id === t.id).sort((a, b) => b.date.localeCompare(a.date));
    if (!mine.length) return '<div data-journal-note hidden></div>';
    const e = mine[0];
    const d = parse(e.date);
    const when = e.date === today() ? tr('aujourd’hui') : tr('le {x} {x2}{x3}',{x:d.getDate(),x2:MONTHS[d.getMonth()],x3:d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''});
    const more = mine.length > 1 ? ` · ${tr('{length} fois en tout',{length:mine.length})}` : '';
    const stars = e.stars ? `<span class="journal-note-stars" aria-label="${trn(e.stars,'{n} étoile sur 5','{n} étoiles sur 5')}">${'★'.repeat(e.stars)}<span aria-hidden="true">${'★'.repeat(5 - e.stars)}</span></span>` : '';
    return `<a class="journal-note glass" href="#/journal" data-journal-note data-focus>
        <span class="journal-note-head">${tr('Dans ton journal')} · ${tr('vu {when}{more}',{when,more})}</span>
        ${stars}${e.note ? `<span class="journal-note-text">${tr('« {note} »', { note: esc(e.note) })}</span>` : ''}</a>`;
  }

  function page() {
    const byId = window.KinoData.byId;
    const mine = entries().filter((e) => window.KinoRights.allowed(titleOf(e)));
    const past = shared()?.past() || [];
    const year = String(new Date().getFullYear());
    const thisYear = mine.filter((e) => e.date.startsWith(year));
    const s = stats(thisYear, (_id, e) => titleOf(e));
    const tiles = [
      [`${s.count}`, trn(s.count,'film vu en {year}','films vus en {year}',{year})],
      [hours(s.minutes), tr('devant l’écran')],
      ...(s.director ? [[esc(s.director), tr('ton réalisateur de l’année')]] : []),
      ...(s.genre ? [[esc(s.genre), tr('le genre que tu as le plus vu')]] : []),
    ];
    const wall = thisYear.filter((e) => byId(e.id)).sort((a, b) => a.date.localeCompare(b.date));
    const months = byMonth(mine);
    let n = 0;
    const html = `<header class="page-head journal-head">
        <h1 class="page-title">${tr('Journal')}</h1>
        <p class="library-count">${tr('Ce que tu as vu, mois par mois. Marque un film « Vu » et il arrive ici.')}</p>
        ${shared()?.failed ? '<p role="alert">'+tr('Ton journal ne peut pas être lu pour le moment. Réessaie dans un instant.')+'</p>' : ''}
        ${past.length ? `<button class="btn glass journal-tools" type="button" data-import data-focus>${tr('Ajouter {x}',{x:past.length > 1 ? tr('les {length} films déjà vus',{length:past.length}) : tr('le film déjà vu')})}</button>` : ''}
      </header>
      ${mine.length ? `
      <section class="journal-stats" aria-label="${tr('Ton année')}">${tiles.map(([v, l], i) => `<p class="journal-stat glass" style="--i:${i}"><b>${v}</b><span>${l}</span></p>`).join('')}</section>
      ${wall.length ? `<section class="journal-wall" aria-labelledby="wall-title">
        <h2 class="shelf-title" id="wall-title">${tr('Le mur de {year}',{year})}</h2>
        <ol class="wall" role="list">${wall.map((e, i) => { const t = byId(e.id); return `<li style="--i:${i}"><a href="#/titre/${t.id}" data-focus title="${esc(t.title)} · ${parse(e.date).getDate()} ${MONTHS[parse(e.date).getMonth()]}" aria-label="${esc(t.title)}"><img src="${poster(t)}" alt="" width="400" height="600" loading="lazy" decoding="async"></a></li>`; }).join('')}</ol>
      </section>` : ''}
      ${months.map((m) => `<section class="journal-month" aria-labelledby="m-${m.key}">
        <h2 class="journal-month-title" id="m-${m.key}">${m.label} <span>${trn(m.items.length,'{n} film','{n} films')}</span></h2>
        <ol class="entries" role="list">${m.items.map((e) => entryHTML(e, titleOf(e), n++)).join('')}</ol>
      </section>`).join('')}`
      : '<div class="library-empty"><p>'+tr('Rien encore. Quand tu marques un film « Vu » sur sa page, il arrive ici, avec la date.')+'</p><a class="btn glass" href="#/films">'+tr('Voir les films')+'</a></div>'}`;
    const latest = mine.length ? titleOf([...mine].sort((a, b) => b.date.localeCompare(a.date))[0]) : byId('mood') || window.KinoData.titles[0];
    return { html, ambient: latest, mount };
  }

  function mount(view, setAmbient, signal) {
    const timers = new Map();
    const flush = (key) => { const t = timers.get(key); if (t) { clearTimeout(t.id); timers.delete(key); t.run(); } };
    const flushAll = () => [...timers.keys()].forEach(flush);
    signal.addEventListener('abort', flushAll);   // a word typed just before leaving is kept
    const redraw = () => { const y = scrollY; view.innerHTML = page().html; scrollTo(0, y); };

    view.addEventListener('change', (e) => {
      const field = e.target.closest('[data-edit]');
      if (!field) return;
      if (!field.checkValidity()) { field.reportValidity(); return; }
      flushAll();
      change(field.closest('[data-entry]').dataset.entry, { [field.dataset.edit]: field.value });
      redraw();
    }, { signal });
    view.addEventListener('click', (e) => {
      if (e.target.closest('[data-import]')) { flushAll(); shared().importPast(); redraw(); return; }
      const b = e.target.closest('[data-remove]');
      if (!b) return;
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = tr('Confirmer le retrait'); return; }
      flushAll();
      const key = b.closest('[data-entry]').dataset.entry;
      save(entries().filter((x) => keyOf(x) !== key));
      redraw();
      view.querySelector('.entry [data-focus]')?.focus({ preventScroll: true });
    }, { signal });

    view.addEventListener('click', (e) => {
      const b = e.target.closest('[data-star]');
      if (!b) return;
      const li = b.closest('[data-entry]');
      const n = Number(b.dataset.star);
      const stars = b.getAttribute('aria-pressed') === 'true' ? 0 : n;   // the same star again clears the note
      change(li.dataset.entry, { stars });
      li.querySelectorAll('[data-star]').forEach((s) => {
        const k = Number(s.dataset.star);
        s.setAttribute('aria-pressed', String(k === stars));
        s.toggleAttribute('data-on', k <= stars);
      });
      if (stars && !window.KinoSpring.reduced()) b.animate?.([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 420, easing: getComputedStyle(document.documentElement).getPropertyValue('--spring-bouncy') || 'ease-out' });
    }, { signal });

    view.addEventListener('input', (e) => {
      const area = e.target.closest('.entry-note');
      if (!area) return;
      const key = area.closest('[data-entry]').dataset.entry;
      clearTimeout(timers.get(key)?.id);
      timers.set(key, { run: () => change(key, { note: area.value.trim() }), id: setTimeout(() => flush(key), SAVE_MS) });
    }, { signal });

    view.addEventListener('focusin', (e) => {   // the room takes the colours of the film in hand
      const li = e.target.closest('[data-entry]');
      const entry = li && entries().find((x) => keyOf(x) === li.dataset.entry);
      if (entry) setAmbient(titleOf(entry));
    }, { signal });
  }

  window.KinoJournal = { entries, add, removeToday, seedIds, byMonth, stats, noteFor, page, iso };
})();
