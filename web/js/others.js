// The titles of the other Kinos (federation), among ours. Everything comes from our own service (/federation-api/shared), which keeps them here:
// a Kino that is slow or off never slows a page down. Without the federation, or for an account it is not open to, nothing of this shows.
// API: window.KinoOthers = { on, start(), row(), home(view, signal), started(), search(q, list), library(kind, pool), page(kino, id), title(id), ready(id), setSeen(t, list, on), post(path, body) }
// Playing them: others-play.js.
(function () {
  'use strict';

  const KEPT = 6;          // lists remembered, so that coming back from a title finds the page as it was
  const FRESH_MS = 5 * 60_000;
  const FOUND = 8;
  const MINE = 'mine', THEIRS = 'theirs';
  const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  // ---------- Pure part (tests/others.test.mjs) ----------

  /** The same orders as the service's. */
  const ORDER = {
    recent: (a, b) => b.added - a.added,
    year: (a, b) => b.year - a.year || (fold(a.title) < fold(b.title) ? -1 : 1),
    title: (a, b) => (fold(a.title) < fold(b.title) ? -1 : fold(a.title) > fold(b.title) ? 1 : 0),
    length: (a, b) => a.mins - b.mins || (fold(a.title) < fold(b.title) ? -1 : 1),
  };
  /**
   * Ours and theirs in one order. While some of theirs are still to come (`more`), ours that belong after them wait too: what is
   * already on screen never moves, the list only grows.
   */
  function blend(ours, theirs, sort, more) {
    const before = ORDER[sort] || ORDER.recent;
    const out = [];
    let i = 0;
    for (const t of theirs) {
      while (i < ours.length && before(ours[i], t) <= 0) { out.push(ours[i]); i += 1; }
      out.push(t);
    }
    return more ? out : [...out, ...ours.slice(i)];
  }
  /** What to ask the service for a choice of the page; null when it can only be about our titles. */
  function asked(kind, state) {
    if (state.where === MINE || state.category || ['started', 'fav'].includes(state.show)) return null;
    const q = new URLSearchParams({ kind, sort: ORDER[state.sort] ? state.sort : 'recent' });
    if (state.genre) q.set('genre', state.genre);
    if (['short', 'hdr'].includes(state.show)) q.set('show', state.show);
    return q.toString();
  }
  /** « Chez Sam », « Chez Sam et 2 autres ». */
  const at = (name) => (/^(chez|at)\s/i.test(name) ? name : tr('Chez {name}', { name }));   // many call their Kino « Chez Camille »
  const placeText = (names) => (names.length > 1 ? trn(names.length - 1, '{place} et {n} autre', '{place} et {n} autres', { place: at(names[0]) }) : at(names[0]));
  const sizeOf = (c) => [c.width >= 3200 ? '4K' : c.width >= 1800 ? 'Full HD' : c.width >= 1200 ? 'HD' : '', { dv: 'Dolby Vision', hdr: 'HDR' }[c.range]].filter(Boolean).join(' · ');

  if (typeof window === 'undefined') { module.exports = { blend, asked, placeText, sizeOf }; return; }

  const live = window.KinoLive;
  const { poster, backdrop, esc } = window.KinoArt;
  const KEY = 'kino2.others';   // { on, where } of each profile, so that the pages are right at once next time
  const kept = () => window.KinoStore.read(KEY, () => ({}));
  const ready = new Map();   // titles as the player knows them, by their name there
  const api = { on: false, start, row, home, search, library, page, title: (id) => ready.get(id), ready: fetchTitle, post: (path, body) => get(path, body), started: () => (api.on ? going : []) };
  let going = [];
  window.KinoOthers = api;
  if (!live) return;

  /** `body`: something to do. It may outlive the page (where the film stopped), and a film may take a while to get ready. */
  async function get(path, body) {
    let res;
    const headers = { 'X-Kino-Token': window.KinoServer.current()?.token || '', ...(body && { 'Content-Type': 'application/json' }) };
    try { res = await fetch('/federation-api/shared' + path, { headers, signal: AbortSignal.timeout(body ? 45_000 : 15_000), ...(body && { method: 'POST', keepalive: body.over === true /* the page is closing */, body: JSON.stringify(body), keepalive: path === '/beat' }) }); } catch { throw new Error(''); }
    const json = await res.json().catch(() => null);
    if (json?.ok) return json.data;
    const said = json?.error ? window.KinoI18n.heard(json.error) : '';
    throw Object.assign(new Error(said), { status: res.status, far: said });
  }

  /** What the service says, in the shape the pages and the drawings know. */
  function shape(t) {
    return { ...t, by: t.by || '', palette: window.KinoLibraryFacts.palette(t.colour, t.kind === 'serie'), motif: t.kind === 'serie' ? 'arch' : 'sun', backdrop: t.back, other: true, genres: t.genres || [], key: `${t.kino}_${t.id}` };
  }

  // ---------- Playing and what was seen ----------

  function keep(t) {
    const full = window.KinoFar.shape(t);
    ready.delete(full.id);
    if (ready.size >= 100) ready.delete(ready.keys().next().value);
    ready.set(full.id, full);
    return full;
  }
  const ask = (kino, id) => get(`/title/${encodeURIComponent(kino)}/${encodeURIComponent(id)}`).then((raw) => shape(raw));
  /** Brings a title up to date before it is played. False, and said, when it cannot be. */
  async function fetchTitle(id) {
    const { kino, id: theirs } = window.KinoFar.parse(id);
    try { keep(await ask(kino, theirs)); return true; } catch (err) { live.say(err.message || tr('Les titres des autres Kino ne sont pas disponibles pour l’instant.')); return false; }
  }
  const setSeen = api.setSeen = (t, list, on) => get('/seen', { kino: t.kino, id: t.farId, list, on });

  const length = (t) => (t.kind === 'serie' ? trn(t.seasons, '{n} saison', '{n} saisons') : t.mins ? (t.mins >= 60 ? tr('{x} h {x2}', { x: Math.floor(t.mins / 60), x2: String(t.mins % 60).padStart(2, '0') }) : tr('{m} min', { m: t.mins })) : '');
  const card = (t) => `<li class="card card--other${t.away ? ' is-away' : ''}">
      <a class="card-link" href="#/ailleurs/${esc(t.kino)}/${esc(t.id)}" data-id="${esc(t.key)}">
        <div class="card-art"><img src="${esc(poster(t))}" data-other="${esc(t.key)}" alt="" loading="lazy" decoding="async" width="400" height="600"></div>
        <p class="card-name">${esc(t.title)}</p>
        <p class="card-meta">${esc([t.year || '', length(t)].filter(Boolean).join(' · '))}</p>
        <p class="card-place">${esc(placeText(t.names))}${t.away ? ` · ${tr('éteint')}` : ''}</p>
      </a></li>`;

  // A picture that does not come (its Kino is off) is drawn instead.
  const shown = new Map();
  const remember = (list) => { if (shown.size > 4000) shown.clear(); list.forEach((t) => shown.set(t.key, t)); return list; };
  document.addEventListener('error', (e) => {
    const t = e.target.dataset?.other && shown.get(e.target.dataset.other);
    if (t && !e.target.dataset.drawn) { e.target.dataset.drawn = '1'; e.target.src = poster({ ...t, id: t.key, poster: '' }); }
  }, true);

  // ---------- Whether there is something ----------

  function setOn(on) {
    api.on = on;
    const was = kept();
    if (Boolean(was.on) !== on) window.KinoStore.write(KEY, { ...was, on });
  }
  /** After the sign-in: what was known last time at once, then what is true now. */
  function start() {
    api.on = Boolean(kept().on);
    if (live.offline) { api.on = false; return; }
    get('').then(({ on }) => on, (err) => (err.status === 401 || err.message ? false : null)).then((on) => {
      // No answer at all: no federation here, or its service restarts.
      const now = on ?? false;
      const changed = now !== api.on;
      setOn(now);
      if (changed && !(scrollY > 0) && !document.querySelector('dialog[open], #player:not([hidden])') && /^(#\/?|#\/(films|series|ailleurs\/.+|titre\/far\..+))?$/.test(location.hash)) dispatchEvent(new Event('kino:refreshed'));
    });
  }

  // ---------- Home ----------

  let recent = [];
  const shelf = () => `<section class="shelf" data-others-row aria-labelledby="row-others" ${recent.length ? '' : 'hidden'}>
      <div class="shelf-head"><h2 class="shelf-title" id="row-others">${tr('Chez les autres')}</h2></div><ul class="track" role="list">${recent.map(card).join('')}</ul></section>`;
  function row() { return api.on ? { id: 'others', title: tr('Chez les autres'), html: shelf() } : null; }
  function home(view, signal) {
    const place = view.querySelector('[data-others-row]');
    if (!place) return;
    get('/recent').then(({ items }) => {
      if (signal.aborted) return;
      const next = remember(items.map(shape));
      const same = JSON.stringify(next) === JSON.stringify(recent);
      recent = next;
      place.hidden = !recent.length;
      if (!same) place.querySelector('.track').innerHTML = recent.map(card).join('');
    }).catch(() => {});
    get('/started').then(({ items }) => {
      const next = items.map((c) => window.KinoFar.going(shape(c)));
      const same = JSON.stringify(next) === JSON.stringify(going);
      going = next;
      if (!same && !signal.aborted && !(scrollY > 0) && !document.querySelector('dialog[open]')) dispatchEvent(new Event('kino:refreshed'));
    }).catch(() => {});
  }

  // ---------- Search ----------

  let typing = 0;
  /** Adds what the others have to the results, once the typing stops. */
  function search(q, list) {
    clearTimeout(typing);
    if (!api.on || q.length < 2) return;
    typing = setTimeout(async () => {
      const { items } = await get('/titles?' + new URLSearchParams({ q, sort: 'year' })).catch(() => ({ items: [] }));
      if (!items.length || !list.isConnected || list.dataset.q !== q) return;
      const found = remember(items.slice(0, FOUND).map(shape));
      const html = `<li class="search-others">${tr('Chez les autres')}</li>` + found.map((t) => `<li><a href="#/ailleurs/${esc(t.kino)}/${esc(t.id)}" data-focus>
          <img src="${esc(poster(t))}" data-other="${esc(t.key)}" alt="" width="40" height="60"><span><b>${esc(t.title)}</b><small>${esc([t.year || '', placeText(t.names)].filter(Boolean).join(' · '))}</small></span></a></li>`).join('');
      list.querySelector('.search-empty')?.remove();
      const more = list.querySelector('.search-more');
      if (more) more.insertAdjacentHTML('beforebegin', html); else list.insertAdjacentHTML('beforeend', html);
    }, 200);
  }

  // ---------- Films and Séries ----------

  const lists = new Map();   // question → { items, total, next, at }
  function listOf(question) {
    const l = lists.get(question);
    return l && Date.now() - l.at < FRESH_MS ? l : null;
  }
  async function more(question) {
    const old = listOf(question);
    if (old && old.next === null) return old;
    const from = old?.next || 0;
    const got = await get(`/titles?${question}&from=${from}`);
    const known = new Set((old?.items || []).map((t) => t.key));
    const l = { items: [...(old?.items || []), ...remember(got.items.map(shape)).filter((t) => !known.has(t.key))], total: got.total, next: got.next, at: old?.at || Date.now() };
    lists.delete(question);
    if (lists.size >= KEPT) lists.delete(lists.keys().next().value);
    lists.set(question, l);
    return l;
  }

  const PLACES = () => [['', tr('Partout')], [MINE, tr('Chez moi seulement')], [THEIRS, tr('Chez les autres')]];
  /**
   * What a library page needs to show theirs among ours. `where()` is the viewer's choice, kept for next time.
   *   mix(ours, state) → { list, total, card }: what can be shown now, without waiting
   *   follow(view, signal, state, draw): fetches the rest as the page is scrolled, and calls draw() when there is more
   */
  function library(kind) {
    if (!api.on) return null;
    const where = () => (PLACES().some(([v]) => v === kept().where) ? kept().where : '');
    const choose = (value) => window.KinoStore.write(KEY, { ...kept(), where: value });
    function mix(ours, state) {
      const question = asked(kind, state);
      const own = state.where === THEIRS ? [] : ours;
      const got = question && listOf(question);
      if (!question) return { list: own, total: 0, mine: own.length };
      return { list: got ? blend(own, got.items, state.sort, got.next !== null) : own, total: got?.total || 0, mine: own.length };
    }
    function follow(view, signal, state, draw) {
      const end = view.querySelector('.library-end');
      let busy = false;
      const note = (text) => { const p = view.querySelector('.library-others-note'); if (p) { p.hidden = !text; p.textContent = text; } };
      async function next() {
        const question = asked(kind, state());
        if (busy || signal.aborted || !question) return;
        const have = listOf(question);
        if (have && (have.next === null || end.getBoundingClientRect().top > innerHeight + 1400)) return;
        busy = true;
        try {
          await more(question);
          note('');
          if (!signal.aborted && asked(kind, state()) === question) draw();
        } catch {
          busy = false;
          if (!signal.aborted) note(tr('Les titres des autres Kino ne sont pas disponibles pour l’instant.'));
          return;
        }
        busy = false;
        next();
      }
      const seen = new IntersectionObserver(next, { rootMargin: '1400px 0px' });
      seen.observe(end);
      signal.addEventListener('abort', () => seen.disconnect());
      return next;
    }
    return { where, choose, mix, follow, places: PLACES() };
  }

  // ---------- The page of a title ----------

  const LANGS = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames([window.KinoI18n.lang], { type: 'language' }) : null;
  const lang = (code) => { try { const name = LANGS?.of(code) || code; return name[0].toUpperCase() + name.slice(1); } catch { return code; } };

  function place(c, t) {
    const words = [sizeOf(c), c.audio.length && tr('Son : {list}', { list: [...new Set(c.audio.map(lang))].join(', ') }), c.subs.length && tr('Sous-titres : {list}', { list: [...new Set(c.subs.map(lang))].join(', ') })].filter(Boolean);
    const text = `<b>${esc(at(c.name))}</b><span>${esc(c.away ? tr('Ce Kino ne répond pas pour l’instant.') : words.join(' · '))}</span>`;
    return `<li class="other-place${c.away ? ' is-away' : ''}">${c.kino === t.kino ? text : `<a data-focus href="#/ailleurs/${esc(c.kino)}/${esc(c.id)}">${text}</a>`}</li>`;
  }

  function seasonsHTML(t) {
    return t.seasons.map(([s, episodes], i) => `<details class="other-season glass" ${i || t.seasons.length > 1 ? '' : 'open'}>
        <summary data-focus>${s ? tr('Saison {s}', { s }) : tr('Épisodes spéciaux')} <small>${trn(episodes.length, '{n} épisode', '{n} épisodes')}</small></summary>
        <ol>${episodes.map(([ep, name, mins]) => `<li><span>${ep || ''}</span><b>${esc(name || tr('Épisode {n}', { n: ep }))}</b><small>${mins ? tr('{m} min', { m: mins }) : ''}</small></li>`).join('')}</ol></details>`).join('');
  }

  function detail(t) {
    const serie = t.kind === 'serie';
    const ours = t.here && window.KinoData.titles.find((o) => o.kind === t.kind && ((t.tmdb && o.tmdbId === t.tmdb) || (t.imdb && o.imdbId === t.imdb)));
    const count = t.seasons.filter(([s]) => s).length || t.seasons.length;
    const playable = canPlay(t);
    return `<article class="detail">
        <div class="detail-art" aria-hidden="true"><div data-back></div></div>
        <div class="detail-grid">
          <img class="detail-poster" src="${esc(poster(t))}" data-other="${esc(t.key)}" alt="${tr('Affiche de {title}', { title: esc(t.title) })}" width="400" height="600">
          <div>
            <p class="eyebrow"><span>${serie ? tr('Série') : tr('Film')}</span>${t.year ? `<span>${t.year}</span>` : ''}${length({ ...t, seasons: count }) ? `<span>${esc(length({ ...t, seasons: count }))}</span>` : ''}${t.cert ? `<span>${esc(t.cert)}</span>` : ''}</p>
            <h1 class="detail-title">${esc(t.title)}</h1>
            ${t.by ? `<p class="detail-by">${serie ? tr('Créée par') : tr('Un film de')} <b>${esc(t.by)}</b></p>` : ''}
            ${t.original && t.original !== t.title ? `<p class="detail-original">${tr('Titre d’origine : {original}', { original: esc(t.original) })}</p>` : ''}
            <p class="detail-line">${esc(t.line)}</p>
            ${t.genres.length ? `<p class="tech-line">${t.genres.map((g) => `<span class="chip">${esc(g)}</span>`).join('')}</p>` : ''}
            ${t.cast.length ? `<p class="other-cast">${tr('Avec {list}', { list: esc(t.cast.join(', ')) })}</p>` : ''}
            <ul class="other-places" role="list">${t.copies.map((c) => place(c, t)).join('')}</ul>
            <div class="actions">
              ${playable ? playHTML(t) : ''}
              ${ours ? `<a class="btn glass glass--prime" data-focus href="#/titre/${ours.id}">${tr('Ouvrir dans ma bibliothèque')}</a>`
    : live.access.ask && t.tmdb ? `<a class="btn glass" data-focus href="#/souhaits/titre/${serie ? 'tv' : 'movie'}-${t.tmdb}">${tr('Demander pour mon Kino')}</a>` : ''}
              <a class="btn glass" data-focus href="#/${serie ? 'series' : 'films'}">${serie ? tr('Toutes les séries') : tr('Tous les films')}</a>
            </div>
          </div>
        </div>
      </article>${!serie ? '' : playable && full(t).episodeList.length ? window.KinoSeries.section(full(t)) : t.seasons.length ? `<section class="other-seasons">${seasonsHTML(t)}</section>` : ''}`;
  }
  const full = (t) => ready.get(window.KinoFar.idOf(t.kino, t.id)) || keep(t);
  /** From this Kino, now, by this account. */
  const canPlay = (t) => t.play && live.access.play && !t.copies.find((c) => c.kino === t.kino)?.away;
  function playHTML(t) {
    const f = full(t), S = window.KinoSeries, serie = f.kind === 'serie';
    if (serie && !f.episodeList.length) return '';
    const [s, e, p] = serie ? S.current(f) : [0, 0, f.progress];
    const where = serie ? ` data-season="${s}" data-ep="${e}"` : '';
    return `<button class="btn glass glass--prime" type="button" data-play="${esc(f.id)}"${where} data-focus><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg>${serie ? S.playLabel(f) : p ? tr('Reprendre') : tr('Lecture')}</button>
              ${serie || p ? `<button class="btn glass" type="button" data-play="${esc(f.id)}" data-restart${where}${p ? '' : ' hidden'} data-focus>${tr('Depuis le début')}</button>` : ''}
              ${serie ? (S.canShuffle(f) ? `<button class="btn glass" type="button" data-random="all" data-focus>${tr('Toute la série au hasard')}</button>` : '') : `<button class="btn glass" type="button" data-other-seen data-focus aria-pressed="${f.played}">${f.played ? tr('Déjà vu') : tr('Marquer comme vu')}</button>`}`;
  }
  /** The buttons and the episodes of a page that has just been drawn. */
  let drawn;
  function enliven(view, t, signal) {
    drawn?.abort();
    drawn = new AbortController();
    const mine = AbortSignal.any([signal, drawn.signal]);
    if (!canPlay(t)) return;
    const f = full(t);
    if (f.kind === 'serie') { window.KinoSeries.mount(view, f, mine); return; }
    const seen = view.querySelector('[data-other-seen]');
    seen?.addEventListener('click', async () => {
      const on = !f.played;
      try { await setSeen(f, null, on); } catch (err) { live.say(err.message || tr('Kino n’a pas enregistré ce changement. Réessaie dans un instant.')); return; }
      f.played = on;
      if (mine.aborted) return;
      seen.setAttribute('aria-pressed', String(on));
      seen.textContent = on ? tr('Déjà vu') : tr('Marquer comme vu');
      pages.delete(t.key);
    }, { signal: mine });
  }

  const pages = new Map();   // key → what the service said: a page seen before opens at once, then is checked
  function page(kino, id) {
    const key = `${kino}_${id}`, known = pages.get(key);
    const html = known ? detail(known) : '<section class="page-head" aria-busy="true"><p class="empty">' + tr('Un instant…') + '</p></section>';
    return { html, titleId: key, ambient: known, mount: (view, setAmbient, signal) => {
      const dress = (t) => { const art = view.querySelector('[data-back]'); if (art) art.style.backgroundImage = `url("${backdrop({ ...t, id: t.key })}")`; };
      if (known) { dress(known); enliven(view, known, signal); }
      ask(kino, id).then((t) => {
        if (signal.aborted) return;
        remember([t]);
        const same = JSON.stringify(t) === JSON.stringify(known);
        if (pages.size > 50) pages.clear();
        pages.set(key, t);
        if (same) return;
        keep(t);
        view.innerHTML = detail(t);
        dress(t);
        live.segmented?.(view);   // the season buttons drawn just now
        enliven(view, t, signal);
        setAmbient(t);
        if (document.documentElement.dataset.screen === 'tv') window.KinoFocus.first(view);
      }).catch((err) => {
        if (signal.aborted || (known && !err.status)) return;
        pages.delete(key);
        view.innerHTML = `<section class="page-head"><h1 class="page-title">${tr('Titre indisponible')}</h1><p class="admin-locked">${esc(err.message || tr('Les titres des autres Kino ne sont pas disponibles pour l’instant.'))}</p><a class="btn glass" data-focus href="#/">${tr('Revenir à l’accueil')}</a></section>`;
      });
    } };
  }

  api.card = card;
})();
