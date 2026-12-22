// Kino v2 mockup: « Souhaits ». The catalogue of what is not in the library yet (search, trending, by genre), a sheet
// to ask for a title (seasons of a series too), and « Mes demandes », where each request is followed live.
// API: window.KinoWishes = { page(view, key) }   view: '' (catalogue) | 'demandes' | 'plateforme' (key: its key)
(function () {
  'use strict';

  const K = window.KinoCatalogue;
  const { poster, backdrop, esc } = window.KinoArt;
  const SENT_MS = 900;     // « Demandé » is shown on the button before the sheet closes
  const TICK_MS = 250;     // how often « Mes demandes » follows the requests
  const STEPS = ['asked', 'accepted', 'downloading', 'available'];
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';

  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const metaOf = (t) => (t.kind === 'serie' ? trn(t.seasons,'{n} saison','{n} saisons') : tr('Film'));
  const seasonsText = (r, t) => {
    if (t.kind !== 'serie') return '';
    if (!r.seasons || r.seasons === 'all') return tr('Toute la série');
    return r.seasons.length > 1 ? tr('Saisons {x}',{x:r.seasons.join(', ')}) : tr('Saison {x}',{x:r.seasons[0]});
  };

  function badge(id) {
    const r = K.request(id);
    if (!r) return '';
    const { state } = K.stateOf(r, Date.now());
    return `<span class="card-badge card-badge--${state}">${state === 'available' ? CHECK : ''}${esc(K.STATES[state])}</span>`;
  }

  const card = (t) => (!window.KinoRights.allowed(t) ? '' : `<li class="card"><button class="card-link card-ask" type="button" data-ask="${t.id}" data-id="${t.id}">
      <div class="card-art"><img src="${poster(t)}" alt="" loading="lazy" decoding="async" width="400" height="600">${badge(t.id)}</div>
      <p class="card-name">${esc(t.title)}</p><p class="card-meta">${t.year} · ${metaOf(t)}</p></button></li>`);

  function tabs(view, count) {
    return `<div class="segmented wishes-tabs" role="group" aria-label="${tr('Souhaits')}">
        <span class="segmented-lens" aria-hidden="true"></span>
        <button type="button" data-goto="#/souhaits" data-focus aria-pressed="${view !== 'demandes'}">Catalogue</button>
        <button type="button" data-goto="#/souhaits/demandes" data-focus aria-pressed="${view === 'demandes'}">${tr('Mes demandes')} <span class="wishes-count">${count}</span></button>
      </div>`;
  }

  // A tile per platform: its name, how many titles, tinted by its own titles' colours (no brand logo or colour).
  const platformTile = (p) => {
    const [a, b] = [p.titles[0].palette[0], (p.titles[1] || p.titles[0]).palette[2]];
    const films = p.titles.filter((t) => t.kind === 'film').length;
    const series = p.titles.length - films;
    const count = [films && trn(films,'{n} film','{n} films'), series && trn(series,'{n} série','{n} séries')].filter(Boolean).join(' · ');
    return `<li><a class="platform" data-focus href="#/souhaits/plateforme/${p.key}" style="--pa:${a};--pb:${b}">
        <span class="platform-name">${esc(p.name)}</span><span class="platform-count">${count}</span>
        <span class="platform-strip" aria-hidden="true">${p.titles.slice(0, 3).map((t) => `<img src="${poster(t)}" alt="" width="60" height="90">`).join('')}</span></a></li>`;
  };

  // ---------- One platform ----------
  function platformHTML(p) {
    if (!p) return `<p class="library-empty">${tr('Cette plateforme n’existe pas dans le catalogue.')} <a href="#/souhaits">${tr('Revenir au catalogue')}</a></p>`;
    return `<div class="library-bar">
        <div class="segmented" role="group" aria-label="${tr('Afficher')}" data-kind>
          <span class="segmented-lens" aria-hidden="true"></span>
          <button type="button" data-value="all" data-focus aria-pressed="true">${tr('Tout')}</button>
          <button type="button" data-value="film" data-focus aria-pressed="false">${tr('Films')}</button>
          <button type="button" data-value="serie" data-focus aria-pressed="false">${tr('Séries')}</button>
        </div>
        <div class="segmented" role="group" aria-label="${tr('Trier par')}" data-sort>
          <span class="segmented-lens" aria-hidden="true"></span>
          <button type="button" data-value="popular" data-focus aria-pressed="true">${tr('Populaires')}</button>
          <button type="button" data-value="newest" data-focus aria-pressed="false">${tr('Récents')}</button>
          <button type="button" data-value="oldest" data-focus aria-pressed="false">${tr('Anciens')}</button>
        </div>
      </div>
      <ul class="grid" role="list" data-plat-list>${p.titles.map(card).join('')}</ul>
      <p class="wishes-demo">${tr('Maquette : quel titre est sur quelle plateforme est inventé.')}</p>`;
  }

  function mountPlatform(view, p, signal) {
    if (!p) return;
    const list = view.querySelector('[data-plat-list]');
    const state = { kind: 'all', sort: 'popular' };
    const paint = () => {
      const swap = () => { list.innerHTML = K.onPlatform(p.titles, state.kind, state.sort).map(card).join(''); };
      if (!document.startViewTransition || window.KinoSpring.reduced()) { swap(); return; }
      list.querySelectorAll('[data-ask]').forEach((b) => { b.closest('.card').style.viewTransitionName = `plat-${b.dataset.ask}`; });
      document.documentElement.classList.add('is-sorting');
      const vt = document.startViewTransition(() => {
        swap();
        list.querySelectorAll('[data-ask]').forEach((b) => { b.closest('.card').style.viewTransitionName = `plat-${b.dataset.ask}`; });
      });
      vt.ready.catch(() => {});
      vt.finished.finally(() => document.documentElement.classList.remove('is-sorting'));
    };
    view.querySelector('[data-kind]').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && b.dataset.value !== state.kind) { state.kind = b.dataset.value; paint(); }
    }, { signal });
    view.querySelector('[data-sort]').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && b.dataset.value !== state.sort) { state.sort = b.dataset.value; paint(); }
    }, { signal });
  }

  // ---------- Catalogue ----------
  function catalogueHTML() {
    return `<section class="wishes-search">
        <label class="search-field">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input type="search" data-find placeholder="${tr('Un film ou une série à demander…')}" autocomplete="off" spellcheck="false" aria-label="${tr('Chercher dans le catalogue')}">
        </label>
        <ul class="grid" role="list" data-found hidden></ul>
        <p class="library-empty" data-nothing hidden></p>
      </section>
      <div data-browse>
        <section class="wishes-platforms" aria-labelledby="row-plat"><div class="shelf-head"><h2 class="shelf-title" id="row-plat">${tr('Plateformes de streaming')}</h2></div>
          <ul class="platforms" role="list">${K.platforms.map(platformTile).join('')}</ul></section>
        <section class="shelf" aria-labelledby="row-trend"><div class="shelf-head"><h2 class="shelf-title" id="row-trend">${tr('Tendances de la semaine')}</h2></div>
          <ul class="track" role="list">${K.trending.map(card).join('')}</ul></section>
        <section class="wishes-genres" aria-labelledby="row-genre">
          <div class="shelf-head"><h2 class="shelf-title" id="row-genre">${tr('Par genre')}</h2></div>
          <div class="filters" role="group" aria-label="${tr('Genre')}">${K.genres.map((g, i) => `<button class="filter" type="button" data-genre="${esc(g)}" aria-pressed="${i === 0}">${esc(g)}</button>`).join('')}</div>
          <ul class="grid" role="list" data-genre-list>${K.titles.filter((t) => t.genres.includes(K.genres[0])).map(card).join('')}</ul>
        </section>
      </div>`;
  }

  function mountCatalogue(view, signal) {
    const input = view.querySelector('[data-find]');
    const found = view.querySelector('[data-found]');
    const nothing = view.querySelector('[data-nothing]');
    const browse = view.querySelector('[data-browse]');
    input.addEventListener('input', () => {
      const q = fold(input.value.trim());
      const hits = q ? K.titles.filter((t) => fold(`${t.title} ${t.by} ${t.year} ${t.genres.join(' ')}`).includes(q)) : [];
      browse.hidden = Boolean(q);
      found.hidden = !hits.length;
      found.innerHTML = hits.map(card).join('');
      nothing.hidden = !q || hits.length > 0;
      nothing.textContent = tr('Rien pour « {x} » dans le catalogue.',{x:input.value.trim()});
    }, { signal });

    const genreList = view.querySelector('[data-genre-list]');
    view.querySelector('.wishes-genres .filters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-genre]');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      b.parentElement.querySelectorAll('[data-genre]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      const swap = () => { genreList.innerHTML = K.titles.filter((t) => t.genres.includes(b.dataset.genre)).map(card).join(''); };
      if (!document.startViewTransition || window.KinoSpring.reduced()) { swap(); return; }
      document.documentElement.classList.add('is-sorting');
      const vt = document.startViewTransition(swap);
      vt.ready.catch(() => {});
      vt.finished.finally(() => document.documentElement.classList.remove('is-sorting'));
    }, { signal });

    // Badges follow the requests (a request made in the sheet, one arriving while the page is open).
    const repaintBadges = () => view.querySelectorAll('[data-ask]').forEach((b) => {
      const art = b.querySelector('.card-art');
      art.querySelector('.card-badge')?.remove();
      art.insertAdjacentHTML('beforeend', badge(b.dataset.ask));
    });
    addEventListener('kino:requests', repaintBadges, { signal });
  }

  // ---------- The sheet to ask for a title ----------
  function sheetHTML(t) {
    const r = K.request(t.id);
    const seasons = t.kind === 'serie'
      ? `<p class="panel-label">${tr('Saisons')}</p>
         <div class="filters ask-seasons" role="group" aria-label="${tr('Saisons')}">
           <button class="filter" type="button" data-season="all" aria-pressed="true">${tr('Toute la série')}</button>
           ${Array.from({ length: t.seasons }, (_, i) => `<button class="filter" type="button" data-season="${i + 1}" aria-pressed="false">${tr('Saison {x}',{x:i + 1})}</button>`).join('')}
         </div>`
      : '';
    let action;
    if (!r && !window.KinoRights.mine().ask) {
      action = '<p class="ask-note ask-note--block">'+tr('Ce profil ne fait pas de demandes. Demande à un adulte de la maison.')+'</p>';
    } else if (!r) {
      action = `${seasons}<div class="actions"><button class="btn glass glass--prime ask-send" type="button" data-send>${tr('Demander')}</button>
        <p class="ask-note">${tr('Tu seras prévenu quand {x}.',{x:t.kind === 'serie' ? tr('elle arrive') : tr('il arrive')})}</p></div>`;
    } else {
      const { state } = K.stateOf(r, Date.now());
      const cancel = state === 'asked' || state === 'refused'
        ? `<button class="btn glass" type="button" data-cancel>${state === 'refused' ? tr('Retirer de mes demandes') : tr('Annuler la demande')}</button>` : '';
      action = `<p class="ask-state">${esc(K.STATES[state])}${seasonsText(r, t) ? ` · ${esc(seasonsText(r, t))}` : ''}</p>
        ${r.reason ? `<p class="ask-note">${esc(r.reason)}</p>` : ''}
        <div class="actions">${cancel}<a class="btn glass" href="#/souhaits/demandes" data-close>${tr('Voir mes demandes')}</a></div>`;
    }
    return `<div class="ask-art" aria-hidden="true" style="background-image:url('${backdrop(t)}')"></div>
      <button class="round glass ask-close" type="button" data-close data-focus aria-label="${tr('Fermer')}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="ask-body">
        <img class="ask-poster" src="${poster(t)}" alt="" width="400" height="600">
        <div class="ask-copy">
          <p class="eyebrow"><span>${t.kind === 'serie' ? tr('Série') : tr('Film')}</span><span>${t.year}</span><span>${esc(t.genres.join(' · '))}</span></p>
          <h2 class="ask-title" id="ask-title">${esc(t.title)}</h2>
          <p class="detail-by">${t.kind === 'serie' ? tr('Créée par') : tr('Un film de')} <b>${esc(t.by)}</b></p>
          <p class="ask-line">${esc(t.line)}</p>
          ${action}
        </div>
      </div>`;
  }

  function openSheet(view, id, back, setAmbient, signal) {
    const t = K.byId(id);
    const dialog = view.querySelector('.ask');
    if (!t || !dialog) return;
    dialog.innerHTML = sheetHTML(t);
    setAmbient(t);
    dialog.showModal();

    let picked = 'all';
    dialog.querySelector('.ask-seasons')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-season]');
      if (!b) return;
      const all = dialog.querySelectorAll('[data-season]');
      if (b.dataset.season === 'all') picked = 'all';
      else {
        const now = new Set(picked === 'all' ? [] : picked);
        const n = Number(b.dataset.season);
        now.has(n) ? now.delete(n) : now.add(n);
        picked = now.size ? [...now].sort((x, y) => x - y) : 'all';
      }
      all.forEach((o) => o.setAttribute('aria-pressed', String(picked === 'all' ? o.dataset.season === 'all' : picked.includes(Number(o.dataset.season)))));
      const send = dialog.querySelector('[data-send]');
      if (send) send.textContent = picked === 'all' ? tr('Demander') : tr('Demander {x}',{x:picked.length > 1 ? tr('{length} saisons',{length:picked.length}) : tr('la saison {x}',{x:picked[0]})});
    }, { signal });

    dialog.querySelector('[data-send]')?.addEventListener('click', (e) => {
      const b = e.currentTarget;
      K.ask(t.id, t.kind === 'serie' ? picked : null);
      b.disabled = true;
      b.classList.add('is-sent');
      b.innerHTML = `${CHECK}${tr('Demandé')}`;
      setTimeout(() => dialog.open && dialog.close(), SENT_MS);
    }, { signal });

    dialog.querySelector('[data-cancel]')?.addEventListener('click', () => {
      K.cancel(t.id);
      dialog.close();
    }, { signal });

    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
    }, { signal });
    dialog.addEventListener('close', () => { if (back?.isConnected) back.focus({ preventScroll: true }); }, { once: true, signal });
  }

  /** The count on « Mes demandes » follows, with a small pop when it grows. */
  function bump(view) {
    const count = view.querySelector('.wishes-count');
    if (!count) return;
    count.textContent = String(K.requests().length);
    count.classList.remove('is-bumped');
    void count.offsetWidth;
    count.classList.add('is-bumped');
  }

  // ---------- Mes demandes ----------
  function stepsHTML(state) {
    const at = STEPS.indexOf(state);
    const labels = [tr('Demandé'), tr('Accepté'), tr('Téléchargement'), tr('Disponible')];
    return `<ol class="request-steps">${labels.map((l, i) =>
      `<li class="${i < at || state === 'available' ? 'is-done' : i === at ? 'is-now' : ''}"><span class="step-dot" aria-hidden="true">${CHECK}</span><span class="step-label">${l}</span></li>`).join('')}</ol>`;
  }

  function rowHTML(r) {
    const t = K.byId(r.id);
    if (!t) return '';
    const { state } = K.stateOf(r, Date.now());
    const sub = seasonsText(r, t);
    return `<li class="request glass" data-req="${t.id}" data-state="${state}">
        <button class="request-poster" type="button" data-ask="${t.id}" data-focus aria-label="${esc(t.title)}"><img src="${poster(t)}" alt="" width="400" height="600"></button>
        <div class="request-main">
          <p class="request-title"><b>${esc(t.title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</p>
          ${state === 'refused'
            ? `<p class="request-reason">${esc(r.reason || tr('Refusé.'))}</p>`
            : `${stepsHTML(state)}<div class="request-bar" aria-hidden="true"><i></i></div><p class="request-note" aria-live="polite"></p>`}
        </div>
        <span class="request-state">${esc(K.STATES[state])}</span>
      </li>`;
  }

  function demandesHTML() {
    const list = K.requests();
    return `<ul class="requests" role="list">${list.map(rowHTML).join('')}</ul>
      <div class="library-empty" data-none ${list.length ? 'hidden' : ''}><p>${tr('Tu n’as rien demandé pour l’instant.')}</p>
        <a class="btn glass" href="#/souhaits">${tr('Parcourir le catalogue')}</a></div>
      <p class="wishes-demo">${tr('Dans cette maquette, une demande avance toute seule en quelques secondes.')}</p>`;
  }

  /** Follows each request: its steps, its bar, what is left; a row that changes state pops once. */
  function mountDemandes(view, signal) {
    const paint = () => view.querySelectorAll('.request').forEach((row) => {
      const r = K.request(row.dataset.req);
      if (!r) { row.remove(); return; }
      const s = K.stateOf(r, Date.now());
      if (row.dataset.state !== s.state) {
        if (s.state !== 'refused') row.querySelector('.request-steps').outerHTML = stepsHTML(s.state);
        row.dataset.state = s.state;
        row.querySelector('.request-state').textContent = K.STATES[s.state];
        row.classList.remove('is-changed');
        void row.offsetWidth;
        row.classList.add('is-changed');
      }
      const bar = row.querySelector('.request-bar i');
      if (bar) bar.style.transform = `scaleX(${s.progress})`;
      const note = row.querySelector('.request-note');
      if (!note) return;
      const text = s.state === 'downloading'
        ? `${Math.round(s.progress * 100)} %${s.leftMs ? ` · ${tr('encore {x} min',{x:Math.max(1, Math.ceil(s.leftMs / 1000))})}` : ''}`
        : s.state === 'available' ? tr('Arrivé dans ta bibliothèque.') : s.state === 'accepted' ? tr('Le téléchargement va commencer.') : tr('En attente de validation.');
      if (note.textContent !== text) note.textContent = text;
    });
    paint();
    const timer = setInterval(paint, TICK_MS);
    signal?.addEventListener('abort', () => clearInterval(timer));
  }

  // ---------- Page ----------
  function page(view, key) {
    const plat = view === 'plateforme' ? K.platform(key) : null;
    const head = view === 'plateforme'
      ? `<header class="page-head"><a class="back-link" data-focus href="#/souhaits">${tr('‹ Catalogue')}</a><h1 class="page-title">${esc(plat?.name || tr('Plateforme'))}</h1></header>`
      : `<header class="page-head wishes-head">
        <h1 class="page-title">${tr('Souhaits')}</h1>
        ${tabs(view, K.requests().length)}
      </header>`;
    const body = view === 'demandes' ? demandesHTML() : view === 'plateforme' ? platformHTML(plat) : catalogueHTML();
    const html = `${head}
      ${body}
      <dialog class="ask glass" aria-labelledby="ask-title"></dialog>`;
    const mount = (root, setAmbient, signal) => {
      window.KinoDrag?.enable(root, signal);
      root.querySelector('.wishes-tabs')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-goto]');
        if (b && b.getAttribute('aria-pressed') !== 'true') location.hash = b.dataset.goto;
      }, { signal });
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ask]');
        if (b && !root.querySelector('.ask').contains(b)) openSheet(root, b.dataset.ask, b, setAmbient, signal);
      }, { signal });
      addEventListener('kino:requests', () => {
        bump(root);
        if (view === 'demandes') {
          const none = root.querySelector('[data-none]');
          if (none) none.hidden = K.requests().length > 0;
        }
      }, { signal });
      if (view === 'demandes') mountDemandes(root, signal);
      else if (view === 'plateforme') mountPlatform(root, plat, signal);
      else mountCatalogue(root, signal);
    };
    return { html, ambient: plat?.titles[0] || K.trending[0], mount };
  }

  window.KinoWishes = { page };
})();
