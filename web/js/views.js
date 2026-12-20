// Kino v2 mockup: the pages. Each view returns HTML for #view plus an optional mount() for its behaviour.
// API: window.KinoViews = { home(), detail(id), grid(kind), list() }
(function () {
  'use strict';

  const { titles, byId, rows } = window.KinoData;
  const { poster, backdrop, esc } = window.KinoArt;
  const myList = new Set(JSON.parse(localStorage.getItem('kino2.list') || '["dune","her","frieren"]'));
  const saveList = () => localStorage.setItem('kino2.list', JSON.stringify([...myList]));

  const ICON = {
    play: '<svg class="fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>',
  };

  const duration = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`);
  const metaOf = (t) => (t.kind === 'serie' ? `${t.seasons} saison${t.seasons > 1 ? 's' : ''}` : duration(t.mins));
  const words = (text) => text.split(' ').map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`).join(' ');

  function card(t) {
    const progress = t.progress ? `<span class="progress"><i style="--p:${t.progress}"></i></span>` : '';
    return `<li class="card">
      <a class="card-link" href="#/titre/${t.id}" data-id="${t.id}">
        <div class="card-art"><img src="${poster(t)}" alt="" loading="lazy" decoding="async" width="400" height="600"></div>${progress}
        <p class="card-name">${esc(t.title)}</p>
        <p class="card-meta">${t.year} · ${metaOf(t)}</p>
      </a></li>`;
  }

  const shelf = (row) => `<section class="shelf" aria-labelledby="row-${row.id}">
      <div class="shelf-head"><h2 class="shelf-title" id="row-${row.id}">${esc(row.title)}</h2></div>
      <ul class="track" role="list">${row.items.map(card).join('')}</ul></section>`;

  function heroCopy(t) {
    return `<p class="eyebrow"><span>${t.kind === 'serie' ? 'Série' : 'Film'}</span><span>${t.year}</span><span>${esc(t.genres.filter((g) => g !== 'Série').join(' · '))}</span><span>${metaOf(t)}</span></p>
      <h1 class="hero-title">${words(t.title)}</h1>
      <p class="hero-line">${esc(t.line)}</p>
      <div class="actions">
        <button class="btn glass glass--prime" type="button" data-play="${t.id}">${ICON.play}${t.progress ? 'Reprendre' : 'Lecture'}</button>
        <a class="btn glass" href="#/titre/${t.id}">${ICON.info}Plus d’infos</a>
      </div>`;
  }

  // ---------- Home ----------
  function home() {
    const featured = byId('bladerunner');
    const html = `<section class="hero">
        <div class="hero-art" aria-hidden="true"><div class="is-on" style="background-image:url('${backdrop(featured)}')"></div><div></div></div>
        <div class="hero-copy" data-hero>${heroCopy(featured)}</div>
      </section>${rows.map(shelf).join('')}`;
    return { html, ambient: featured, mount: mountHome };
  }

  /** Focusing or hovering a card retints the room after a short pause (no flicker while sweeping). */
  function mountHome(view, setAmbient, signal) {
    let timer = 0;
    signal?.addEventListener('abort', () => clearTimeout(timer));
    const onCard = (e) => {
      const link = e.target.closest('.card-link');
      if (!link) return;
      clearTimeout(timer);
      timer = setTimeout(() => setAmbient(byId(link.dataset.id)), 260);
    };
    view.addEventListener('focusin', onCard);
    view.addEventListener('pointerover', onCard);
    enableDrag(view, signal);
  }

  /** Mouse drag on the shelves, with a glide on release; a drag never opens a title. */
  function enableDrag(view, signal) {
    view.querySelectorAll('.track').forEach((track) => {
      let x0 = 0, left0 = 0, moved = false, down = false, vx = 0, lastX = 0, lastT = 0;
      track.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        down = true; moved = false; x0 = lastX = e.clientX; left0 = track.scrollLeft; lastT = performance.now(); vx = 0;
      });
      window.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - x0;
        if (!moved && Math.abs(dx) > 6) { moved = true; track.style.scrollSnapType = 'none'; track.setPointerCapture?.(e.pointerId); }
        if (!moved) return;
        const now = performance.now();
        vx = (e.clientX - lastX) / Math.max(1, now - lastT); lastX = e.clientX; lastT = now;
        track.scrollLeft = left0 - dx;
      }, { signal });
      window.addEventListener('pointerup', () => {
        if (!down) return;
        down = false;
        if (!moved) return;
        track.scrollBy({ left: -vx * 320, behavior: 'smooth' });
        setTimeout(() => { track.style.scrollSnapType = ''; }, 420);
      }, { signal });
      track.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
      track.addEventListener('dragstart', (e) => e.preventDefault());
    });
  }

  // ---------- Title page ----------
  function detail(id) {
    const t = byId(id);
    if (!t) return { html: '<p class="empty">Ce titre n’existe pas.</p>' };
    const inList = myList.has(t.id);
    const related = titles.filter((o) => o.id !== t.id && o.genres.some((g) => t.genres.includes(g))).slice(0, 10);
    const serie = t.kind === 'serie';
    const S = window.KinoSeries;
    const [cs, ce] = serie ? S.current(t) : [];
    const playAttrs = serie ? ` data-season="${cs}" data-ep="${ce}"` : '';
    const playText = serie ? S.playLabel(t) : t.progress ? 'Reprendre' : 'Lecture';
    const version = serie ? '' : `<div class="panel-row"><span class="panel-label">Version</span>
                <div class="segmented" data-setting="version">
                  <span class="segmented-lens" aria-hidden="true"></span>
                  <button type="button" data-value="cine" data-focus aria-pressed="true">Cinéma</button>
                  <button type="button" data-value="real" data-focus aria-pressed="false">Version longue</button>
                </div></div>`;
    const html = `<article class="detail">
        <div class="detail-art" aria-hidden="true"><div style="background-image:url('${backdrop(t)}')"></div></div>
        <div class="detail-grid">
          <img class="detail-poster" src="${poster(t)}" alt="Affiche de ${esc(t.title)}" width="400" height="600">
          <div>
            <p class="eyebrow"><span>${t.kind === 'serie' ? 'Série' : 'Film'}</span><span>${t.year}</span><span>${metaOf(t)}</span></p>
            <h1 class="detail-title">${esc(t.title)}</h1>
            <p class="detail-by">${t.kind === 'serie' ? 'Créée par' : 'Un film de'} <b>${esc(t.by)}</b></p>
            <p class="detail-line">${esc(t.line)}</p>
            <div class="actions">
              <button class="btn glass glass--prime" type="button" data-play="${t.id}"${playAttrs}>${ICON.play}${playText}</button>
              <button class="btn btn--icon glass" type="button" data-list="${t.id}" aria-pressed="${inList}" aria-label="${inList ? 'Retirer de ma liste' : 'Ajouter à ma liste'}">${inList ? ICON.check : ICON.plus}</button>
            </div>
            <div class="${serie ? 'tech-line' : 'panel glass'}">
              ${version}
              <div class="panel-row"><span class="panel-label">Image et son</span>${t.tech.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>
            </div>
          </div>
        </div>
      </article>
      ${serie ? S.section(t) : ''}
      ${related.length ? shelf({ id: 'related', title: 'Dans le même esprit', items: related }) : ''}`;
    return { html, ambient: t, mount: (view, _set, signal) => { enableDrag(view, signal); mountList(view); if (serie) S.mount(view, t, signal); } };
  }

  function mountList(view) {
    view.querySelectorAll('[data-list]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.list;
      const now = !myList.has(id);
      now ? myList.add(id) : myList.delete(id);
      saveList();
      b.setAttribute('aria-pressed', String(now));
      b.setAttribute('aria-label', now ? 'Retirer de ma liste' : 'Ajouter à ma liste');
      b.innerHTML = now ? ICON.check : ICON.plus;
      b.animate?.([{ transform: 'scale(.8)' }, { transform: 'scale(1)' }], { duration: 420, easing: getComputedStyle(document.documentElement).getPropertyValue('--spring-bouncy') || 'ease-out' });
    }));
  }

  // ---------- Grids ----------
  function grid(kind) {
    const pool = titles.filter((t) => t.kind === kind);
    const genres = [...new Set(pool.flatMap((t) => t.genres))].filter((g) => g !== 'Série');
    const title = kind === 'serie' ? 'Séries' : 'Films';
    const html = `<header class="page-head"><h1 class="page-title">${title}</h1>
        <div class="filters" role="group" aria-label="Genre">
          <button class="filter" type="button" aria-pressed="true" data-genre="">Tout</button>
          ${genres.map((g) => `<button class="filter" type="button" aria-pressed="false" data-genre="${esc(g)}">${esc(g)}</button>`).join('')}
        </div></header>
      <ul class="grid" role="list">${pool.map(card).join('')}</ul>`;
    return { html, ambient: pool[0], mount: (view) => mountFilters(view, pool) };
  }

  function mountFilters(view, pool) {
    const list = view.querySelector('.grid');
    view.querySelectorAll('.filter').forEach((f) => f.addEventListener('click', () => {
      view.querySelectorAll('.filter').forEach((o) => o.setAttribute('aria-pressed', String(o === f)));
      const g = f.dataset.genre;
      const shown = pool.filter((t) => !g || t.genres.includes(g));
      const swap = () => { list.innerHTML = shown.map(card).join(''); };
      document.startViewTransition && !window.KinoSpring.reduced() ? document.startViewTransition(swap) : swap();
    }));
  }

  function list() {
    const items = [...myList].map(byId).filter(Boolean);
    const html = `<header class="page-head"><h1 class="page-title">Ma liste</h1></header>
      ${items.length ? `<ul class="grid" role="list">${items.map(card).join('')}</ul>` : '<p class="empty">Ta liste est vide. Ajoute un titre depuis sa page avec le bouton +.</p>'}`;
    return { html, ambient: items[0] || byId('mood') };
  }

  window.KinoViews = { home, detail, grid, list, heroCopy };
})();
