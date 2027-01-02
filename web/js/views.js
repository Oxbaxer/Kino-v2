// Kino v2 mockup: the pages. Each view returns HTML for #view plus an optional mount() for its behaviour.
// API: window.KinoViews = { home(), detail(id), grid(kind), list() }
(function () {
  'use strict';

  const { titles, byId, rows } = window.KinoData;
  const { poster, backdrop, esc } = window.KinoArt;

  const ICON = {
    play: '<svg class="fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>',
  };

  const duration = (m) => (m >= 60 ? tr('{x} h {x2}',{x:Math.floor(m / 60),x2:String(m % 60).padStart(2, '0')}) : tr('{m} min',{m}));
  const metaOf = (t) => (t.kind === 'serie' ? trn(t.seasons,'{n} saison','{n} saisons') : duration(t.mins));
  const words = (text) => text.split(' ').map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`).join(' ');

  function card(t, credit = false, caption = t.by) {
    if (!window.KinoRights.allowed(t)) return '';   // « tout public seulement »: the other titles are not shown
    const seen = window.KinoFilm?.isSeen(t.id);
    const p = window.KinoData.progressOf(t);
    const progress = p && !seen ? `<span class="progress"><i style="--p:${p}"></i></span>` : '';
    const seenMark = seen ? '<span class="card-seen" title="'+tr('Vu')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg><span class="sr-only">'+tr('Vu')+'</span></span>' : '';
    return `<li class="card">
      <a class="card-link" href="#/titre/${t.id}" data-id="${t.id}">
        <div class="card-art"><img src="${poster(t)}" alt="" loading="lazy" decoding="async" width="400" height="600">${seenMark}</div>${progress}
        <p class="card-name">${esc(t.title)}</p>
        <p class="card-meta">${[t.year, metaOf(t), t.rating?.imdb != null && window.KinoLibraryFacts.ratingText({ imdb: t.rating.imdb })[0]].filter(Boolean).join(' · ')}</p>
        ${credit === true ? `<span class="cycle-by">${esc(caption)}</span>` : ''}
      </a></li>`;
  }

  const shelf = (row) => (!row.items.some(window.KinoRights.allowed) ? '' : `<section class="shelf" aria-labelledby="row-${row.id}">
      <div class="shelf-head"><h2 class="shelf-title" id="row-${row.id}">${esc(row.title)}</h2></div>
      <ul class="track" role="list">${row.items.map(card).join('')}</ul></section>`);

  function heroCopy(t) {
    return `<p class="eyebrow"><span>${t.kind === 'serie' ? tr('Série') : tr('Film')}</span><span>${t.year}</span><span>${esc(t.genres.filter((g) => g !== 'Série').join(' · '))}</span><span>${metaOf(t)}</span></p>
      <h1 class="hero-title">${words(t.title)}</h1>
      <p class="hero-line">${esc(t.line)}</p>
      <div class="actions">
        <button class="btn glass glass--prime" type="button" data-play="${t.id}">${ICON.play}${window.KinoData.progressOf(t) ? tr('Reprendre') : tr('Lecture')}</button>
        <a class="btn glass" href="#/titre/${t.id}">${ICON.info}${tr('Plus d’infos')}</a>
      </div>`;
  }

  // ---------- Home: home.js ----------
  const home = () => window.KinoHome.page();

  /** Mouse drag on the shelves, with a glide that always lands on a poster (drag.js). */
  const enableDrag = (view, signal) => window.KinoDrag.enable(view, signal);

  // ---------- Title page ----------
  function detail(id) {
    const t = byId(id);
    if (!t) return { html: '<p class="empty">'+tr('Ce titre n’existe pas.')+'</p>' };
    if (!window.KinoRights.allowed(t)) return { html: '<section class="page-head"><h1 class="page-title">'+tr('Pas pour ce profil')+'</h1><p class="admin-locked">'+tr('Ce profil ne montre que les films et séries tout public.')+'</p><a class="btn glass" href="#/">'+tr('Revenir à l’accueil')+'</a></section>' };
    const inList = window.KinoMyList.has(t.id);
    const serie = t.kind === 'serie';
    const F = window.KinoFilm;
    const sameDirector = serie ? [] : F.byDirector(t);
    const related = titles.filter((o) => o.id !== t.id && window.KinoRights.allowed(o) && !sameDirector.includes(o) && o.genres.some((g) => t.genres.includes(g))).slice(0, 10);
    const S = window.KinoSeries;
    const [cs, ce, cp] = serie ? S.current(t) : [];
    const playAttrs = serie ? ` data-season="${cs}" data-ep="${ce}"` : '';
    const playText = serie ? S.playLabel(t) : window.KinoData.progressOf(t) ? tr('Reprendre') : tr('Lecture');
    const html = `<article class="detail">
        <div class="detail-art" aria-hidden="true"><div style="background-image:url('${backdrop(t)}')"></div></div>
        <div class="detail-grid">
          <img class="detail-poster" src="${poster(t)}" alt="${tr('Affiche de {title}',{title:esc(t.title)})}" width="400" height="600">
          <div>
            <p class="eyebrow"><span>${t.kind === 'serie' ? tr('Série') : tr('Film')}</span><span>${t.year}</span><span>${metaOf(t)}</span></p>
            <h1 class="detail-title">${esc(t.title)}</h1>
            <p class="detail-by" ${t.by ? "" : "hidden"}>${t.kind === 'serie' ? tr('Créée par') : tr('Un film de')} <b>${serie ? esc(t.by) : `<a class="by-link" data-focus href="${window.KinoExplore.url('auteurs',t.by)}">${esc(t.by)}</a>`}</b></p>
            ${t.original && t.original !== t.title ? `<p class="detail-original">${tr('Titre d’origine : {original}',{original:esc(t.original)})}</p>` : ''}
            ${t.demo ? '<small class="fiction">'+tr('Film fictif')+' · '+tr('Démonstration')+'</small>' : ''}
            <p class="detail-line">${esc(t.line)}</p>
            ${t.rating ? `<p class="tech-line ratings" aria-label="${tr('Notes des critiques')}">${window.KinoLibraryFacts.ratingText(t.rating).map((x) => `<span class="chip">${x}</span>`).join('')}</p>` : ''}
            ${serie ? '' : F.timing(t) + window.KinoDisc.cuts(t)}
            ${serie ? '' : window.KinoJournal.noteFor(t)}
            <div class="actions">
              <button class="btn glass glass--prime" type="button" data-play="${t.id}"${playAttrs}>${ICON.play}${playText}</button>
              ${serie || (t.live && t.progress) ? `<button class="btn glass" type="button" data-play="${t.id}" data-restart${playAttrs}${serie && !cp ? ' hidden' : ''}>${tr('Depuis le début')}</button>` : ''}
              <button class="btn btn--icon glass" type="button" data-list="${t.id}" aria-pressed="${inList}" aria-label="${inList ? tr('Retirer de ma liste') : tr('Ajouter à ma liste')}">${inList ? ICON.check : ICON.plus}</button>
              ${F.favButton(t)}
              ${serie ? '' : F.seenButton(t)}
              ${serie && S.canShuffle(t) ? '<button class="btn glass" type="button" data-random="all">'+tr('Toute la série au hasard')+'</button>' : ''}
              <button class="btn glass" type="button" ${t.live?"hidden":""} data-trailer="${t.id}">${ICON.play}${tr('Bande-annonce')}</button>
              ${!t.live||window.KinoSharing.flags().join?window.KinoTogether.button(t):''}
              ${t.live&&window.KinoSharing.flags().download?'<button type="button" class="btn glass" data-focus data-keep="'+t.id+'">'+tr('Télécharger')+'</button>':''}
              ${t.live&&window.KinoMove?window.KinoMove.button(t):''}
              ${window.KinoRights.feature('map') ? `<a class="btn glass" data-focus href="${window.KinoLinks.url('titre', t.id)}">${tr('Carte des liens')}</a>` : ''}
              ${serie && t.live && window.KinoLive.access.ask && /^\d+$/.test(t.tmdbId) ? `<a class="btn glass" data-focus href="#/souhaits/titre/tv-${t.tmdbId}">${tr('Demander d’autres épisodes')}</a>` : ''}
              ${serie || t.live ? '' : window.KinoOffline.button(t)}
            </div>
            ${serie ? `<div class="tech-line">${t.tech.map((x) => `<span class="chip">${esc(tr(x))}</span>`).join('')}</div>` : F.facts(t)}
          </div>
        </div>
      </article>
      ${serie ? S.section(t) + window.KinoDisc.cast(t) : window.KinoDisc.sections(t)}
      ${sameDirector.length ? shelf({ id: 'director', title: `${tr('Du même réalisateur')} · ${t.by}`, items: sameDirector }) : ''}
      ${related.length ? shelf({ id: 'related', title: tr('Dans le même esprit'), items: related }) : ''}`;
    return { html, ambient: t, mount: (view, _set, signal) => { enableDrag(view, signal); mountList(view); window.KinoMove?.mount(view); F.mountFav(view, t, signal); if (serie) S.mount(view, t, signal); else { F.mount(view, t, signal); window.KinoDisc.mount(view,t,signal); if(!t.live) window.KinoOffline.mountButton(view, t, signal); } } };
  }

  function mountList(view) {
    view.querySelectorAll('[data-list]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.list;
      const now = window.KinoMyList.toggle(id);
      b.setAttribute('aria-pressed', String(now));
      b.setAttribute('aria-label', now ? tr('Retirer de ma liste') : tr('Ajouter à ma liste'));
      b.innerHTML = now ? ICON.check : ICON.plus;
      b.animate?.([{ transform: 'scale(.8)' }, { transform: 'scale(1)' }], { duration: 420, easing: getComputedStyle(document.documentElement).getPropertyValue('--spring-bouncy') || 'ease-out' });
    }));
  }

  // ---------- Films and Séries pages: library.js ----------
  const grid = (kind) => window.KinoLibrary.page(kind);

  const list = () => window.KinoMyList.page();   // mylist.js

  window.KinoViews = { home, detail, grid, list, heroCopy, card, shelf };
})();
