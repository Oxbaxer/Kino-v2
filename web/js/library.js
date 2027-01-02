// Kino v2 mockup: the Films and Séries pages. Quick filters (what you have not seen, what you started, short
// films, HDR), genre, sort, a count, « Au hasard »; when the list changes, each poster glides to its new place.
// The choice is kept for the session, so coming back from a title page finds the page as it was left.
// API: window.KinoLibrary = { page(kind), query(pool, state, facts) }
(function () {
  'use strict';

  const { titles } = window.KinoData;
  const { esc } = window.KinoArt;
  const SHORT_MINS = 120;
  const MOVING = 400;
  const PICK_MS = 520;   // the chosen poster is shown before its page opens

  const SHOWS = {
    film: [['all', tr('Tous')], ['unseen', tr('Pas encore vus')], ['started', tr('Commencés')], ['short', tr('Moins de 2 h')], ['hdr', '4K HDR'], ['fav', tr('Favoris')]],
    serie: [['all', tr('Toutes')], ['started', tr('En cours')], ['unseen', tr('Pas commencées')], ['fav', tr('Favoris')]],
  };
  const SORTS = {
    film: [['recent', tr('Récents')], ['year', tr('Année')], ['title', tr('Titre')], ['length', tr('Durée')]],
    serie: [['recent', tr('Récentes')], ['year', tr('Année')], ['title', tr('Titre')]],
  };

  /** What the viewer has done with a title: started, finished. */
  function factsOf(t) {
    if (t.kind === 'serie') {
      const [s, e, p] = window.KinoSeries.current(t);
      if (t.live) {
        const seen = t.episodeList.length > 0 && t.episodeList.every((x) => x.seen >= 1 || !x.season);
        return { started: !seen && t.episodeList.some((x) => x.seen > 0), seen, fav: t.favorite };
      }
      return { started: s > 1 || e > 1 || p > 0, seen: false, fav: window.KinoFilm.isFav(t) };
    }
    const seen = window.KinoFilm?.isSeen(t.id) ?? false;
    return { started: !seen && window.KinoData.progressOf(t) > 0, seen, fav: window.KinoFilm?.isFav(t) };
  }

  const KEEP = {
    all: () => true,
    unseen: (t, f) => !f.seen && !f.started,
    started: (t, f) => f.started,
    fav: (t, f) => Boolean(f.fav),
    short: (t) => t.mins < SHORT_MINS,
    hdr: (t) => t.hdr ?? (t.tech.includes('4K') && (t.tech.includes('HDR10') || t.tech.includes('Dolby Vision'))),
  };
  const ORDER = {
    recent: (a, b) => b.added - a.added,
    year: (a, b) => b.year - a.year,
    title: (a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }),
    length: (a, b) => a.mins - b.mins,
  };

  const ORDINARY = ':ordinary';   // the titles of no category
  const inCategory = (t, category) => !category || (category === ORDINARY ? !t.category : t.category === category);

  /** The categories to choose from, [value, label]; none when every title is an ordinary one. */
  function categoriesOf(pool, kind) {
    const names = [...new Set(pool.map((t) => t.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    if (!names.length) return [];
    const ordinary = pool.some((t) => !t.category) ? [[ORDINARY, kind === 'serie' ? tr('Séries') : tr('Films')]] : [];
    return [['', tr('Toutes les catégories')], ...ordinary, ...names.map((n) => [n, tr(n)])];
  }

  /** The titles shown for a state { show, category, genre, sort }; pure, so it can be tested. */
  function query(pool, state, facts = factsOf) {
    const keep = KEEP[state.show] || KEEP.all;
    return pool
      .filter((t) => keep(t, facts(t)) && inCategory(t, state.category) && (!state.genre || t.genres.includes(state.genre)))
      .sort(ORDER[state.sort] || ORDER.recent);
  }

  const storeKey = (kind) => `kino2.library.${kind}`;
  function load(kind) {
    try { return { show: 'all', category: '', genre: '', sort: 'recent', ...JSON.parse(sessionStorage.getItem(storeKey(kind)) || '{}') }; }
    catch { return { show: 'all', category: '', genre: '', sort: 'recent' }; }
  }
  const save = (kind, state) => sessionStorage.setItem(storeKey(kind), JSON.stringify(state));

  function countText(kind, shown, total) {
    const x = kind === 'film' ? trn(shown, 'film', 'films') : trn(shown, 'série', 'séries');
    return shown === total ? `${total} ${x}` : tr('{shown} {x} sur {total}', { shown, x, total });
  }

  const chip = (group, value, label, on) =>
    `<button class="filter" type="button" data-${group}="${esc(value)}" aria-pressed="${on}">${esc(label)}</button>`;

  function page(kind) {
    const pool = titles.map((t, i) => ({ ...t, added: t.live ? t.added : i })).filter((t) => t.kind === kind && window.KinoRights.allowed(t));
    const loaded = load(kind);
    const categories = categoriesOf(pool, kind);
    // A category that is gone since shows everything again.
    const state = categories.some(([v]) => v === loaded.category) ? loaded : { ...loaded, category: '' };
    const others = window.KinoOthers?.library(kind) || null;   // the titles of the other Kinos, if this account sees them
    state.where = others?.where() || '';
    const genres = [...new Set(pool.flatMap((t) => t.genres))].filter((g) => g !== 'Série').sort((a, b) => a.localeCompare(b, 'fr'));
    const { list: shown, text } = content(kind, pool, state, others);
    const select = (group, label, options) => `<label>${label}<select data-choice="${group}">${options.map(([value, name]) =>
      `<option value="${esc(value)}" ${state[group] === value ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>`;
    const html = `<header class="page-head library-head">
        <div class="library-title">
          <h1 class="page-title">${kind === 'serie' ? tr('Séries') : tr('Films')}</h1>
          <p class="library-count" aria-live="polite">${text}</p>
          ${kind === 'film' ? '<a href="#/explorer" class="btn glass library-pick explore-link" data-focus>'+tr('Explorer')+'</a>' : ''}
          <button class="btn glass library-pick" type="button" aria-label="${tr('Au hasard')}" title="${tr('Au hasard')}" data-pick>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01"/></svg>${tr('Au hasard')}</button>
        </div>
        <div class="mobile-choices${categories.length || others ? ' mobile-choices--four' : ''}">
          ${categories.length ? select("category",tr('Catégorie'),categories) : ''}
          ${others ? select("where",tr('Où'),others.places) : ''}
          ${select("show",tr('Afficher'),SHOWS[kind])}
          ${select("genre",tr('Genre'),[["",tr('Tous les genres')], ...genres.map(g => [g,g])])}
          ${select("sort",tr('Trier par'),SORTS[kind])}
        </div>
        ${categories.length ? `<div class="filters filters--category" role="group" aria-label="${tr('Catégorie')}">${categories.map(([v, l]) => chip('category', v, l, v === state.category)).join('')}</div>` : ''}
        ${others ? `<div class="filters filters--category" role="group" aria-label="${tr('Où')}">${others.places.map(([v, l]) => chip('where', v, l, v === state.where)).join('')}</div>` : ''}
        <div class="library-bar">
          <div class="filters" role="group" aria-label="${tr('Afficher')}">${SHOWS[kind].map(([v, l]) => chip('show', v, l, v === state.show)).join('')}</div>
          <div class="library-sort"><span class="panel-label" id="sort-${kind}">${tr('Trier par')}</span>
            <div class="segmented" role="group" aria-labelledby="sort-${kind}">
              <span class="segmented-lens" aria-hidden="true"></span>
              ${SORTS[kind].map(([v, l]) => `<button type="button" data-sort="${v}" data-focus aria-pressed="${v === state.sort}">${esc(l)}</button>`).join('')}
            </div></div>
        </div>
        <div class="filters filters--genres" role="group" aria-label="${tr('Genre')}">${chip('genre', '', tr('Tous les genres'), !state.genre)}${genres.map((g) => chip('genre', g, g, g === state.genre)).join('')}</div>
      </header>
      <ul class="grid" role="list">${shown.map(cardOf).join('')}</ul>${others ? '<div class="library-end"></div><p class="library-others-note" role="status" hidden></p>' : ''}
      <div class="library-empty" ${shown.length ? 'hidden' : ''}><p>${tr('Rien ne correspond à ces choix.')}</p>
        <button class="btn glass" type="button" data-reset>${tr('Tout afficher')}</button></div>`;
    return { html, ambient: shown[0] || pool[0], mount: (view, setAmbient, signal) => mount(view, kind, pool, state, others, setAmbient, signal) };
  }

  const cardOf = (t) => (t.other ? window.KinoOthers.card(t) : window.KinoViews.card(t));

  /** What the page shows for a choice, and how it says it: ours, and theirs as far as they are known. */
  function content(kind, pool, state, others) {
    const ours = query(pool, state);
    if (!others) return { list: ours, text: countText(kind, ours.length, pool.length) };
    const { list, total, mine } = others.mix(ours, state);
    const text = total ? `${countText(kind, mine + total, mine + total)}${mine ? ` · ${tr('{n} chez d’autres', { n: total })}` : ''}` : countText(kind, mine, state.where === 'theirs' ? 0 : pool.length);
    return { list, text };
  }

  function mount(view, kind, pool, initial, others, setAmbient, signal) {
    let state = { ...initial };
    const list = view.querySelector('.grid');
    let pickTimer = 0;
    const choices = view.querySelectorAll('[data-choice]');
    choices.forEach(el => el.addEventListener('change', () => apply({ ...state, [el.dataset.choice]: el.value }), {signal}));
    signal?.addEventListener('abort', () => clearTimeout(pickTimer));

    /** Each poster keeps a name during the change, so the browser glides it from its old place to its new one. */
    const name = (scope) => scope.querySelectorAll('.card-link').forEach((a) => {
      a.parentElement.style.viewTransitionName = `lib-${a.dataset.id}`;
      a.parentElement.style.setProperty('view-transition-class', 'lib-card');
    });
    const unname = () => list.querySelectorAll('.card').forEach((li) => { li.style.viewTransitionName = ''; li.style.removeProperty('view-transition-class'); });

    function apply(next) {
      if (others && next.where !== state.where) others.choose(next.where);
      state = next;
      save(kind, state);
      choices.forEach(el => { el.value = state[el.dataset.choice]; });
      view.querySelectorAll('[data-show]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.show === state.show)));
      view.querySelectorAll('[data-category]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.category === state.category)));
      view.querySelectorAll('[data-genre]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.genre === state.genre)));
      view.querySelectorAll('[data-where]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.where === state.where)));
      const { list: shown, text } = content(kind, pool, state, others);
      view.querySelector('.library-count').textContent = text;
      const swap = () => {
        list.innerHTML = shown.map(cardOf).join('');
        more?.();
        view.querySelector('.library-empty').hidden = shown.length > 0;
        if (moving) name(list);
      };
      // Hundreds of posters gliding at once would stop the page.
      const moving = document.startViewTransition && !window.KinoSpring.reduced() && list.childElementCount <= MOVING;
      if (!moving) { swap(); return; }
      name(list);
      document.documentElement.classList.add('is-sorting');
      const vt = document.startViewTransition(swap);
      vt.ready.catch(() => {});   // skipped (window resized, another change): the list is already up to date
      vt.finished.finally(() => {
        document.documentElement.classList.remove('is-sorting');
        unname();
      });
      if (shown[0]) setAmbient(shown[0]);
    }

    /** More of theirs came: what is on screen stays, the rest is added below. */
    const more = others?.follow(view, signal, () => state, () => {
      const { list: shown, text } = content(kind, pool, state, others);
      view.querySelector('.library-count').textContent = text;
      view.querySelector('.library-empty').hidden = shown.length > 0;
      const ids = shown.map((t) => String(t.key || t.id));
      const here = [...list.querySelectorAll('.card-link')].map((a) => a.dataset.id);
      if (here.every((id, i) => id === ids[i])) { if (ids.length > here.length) list.insertAdjacentHTML('beforeend', shown.slice(here.length).map(cardOf).join('')); return; }
      const focus = document.activeElement?.closest?.('.grid .card-link')?.dataset.id;
      list.innerHTML = shown.map(cardOf).join('');
      if (focus) list.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
    });

    view.addEventListener('click', (e) => {
      const b = e.target.closest('[data-where], [data-show], [data-category], [data-genre], [data-sort], [data-reset], [data-pick]');
      if (!b) return;
      if (b.dataset.where !== undefined) { if (b.dataset.where !== state.where) apply({ ...state, where: b.dataset.where }); }
      else if (b.dataset.show !== undefined && b.dataset.show !== state.show) apply({ ...state, show: b.dataset.show });
      else if (b.dataset.category !== undefined && b.dataset.category !== state.category) apply({ ...state, category: b.dataset.category });
      else if (b.dataset.genre !== undefined && b.dataset.genre !== state.genre) apply({ ...state, genre: b.dataset.genre });
      else if (b.dataset.sort !== undefined && b.dataset.sort !== state.sort) apply({ ...state, sort: b.dataset.sort });
      else if (b.hasAttribute('data-reset')) {
        apply({ ...state, show: 'all', category: '', genre: '', where: '' });
        view.querySelectorAll('.filters').forEach((f) => f.scrollTo({ left: 0 }));
      } else if (b.hasAttribute('data-pick')) pick();
    }, { signal });

    /** « Au hasard »: a poster among those shown is lit, then its page opens (the poster morphs into it). */
    function pick() {
      const links = [...list.querySelectorAll('.card-link')];
      if (!links.length) return;
      const link = links[Math.floor(Math.random() * links.length)];
      if (window.KinoSpring.reduced()) { link.click(); return; }
      list.querySelectorAll('.is-picked').forEach((c) => c.classList.remove('is-picked'));
      link.closest('.card').classList.add('is-picked');
      link.scrollIntoView({ behavior: 'smooth', block: 'center' });
      clearTimeout(pickTimer);
      pickTimer = setTimeout(() => link.click(), PICK_MS);
    }
  }

  window.KinoLibrary = { page, query, categoriesOf };
})();
