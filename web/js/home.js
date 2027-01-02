// Kino v2 mockup: the home page. The featured titles take turns at the top (dots to choose; it waits while you
// look at it), and « Reprendre » shows wide stills that start playing where you stopped.
// API: window.KinoHome = { page(), sections() }
(function () {
  'use strict';

  const { byId, rows } = window.KinoData;
  const { backdrop, still, esc } = window.KinoArt;
  function copyFor(t,selection) {
    const reason = selection.find(p=>p.t===t)?.reason;
    return (reason ? `<p class="pick-reason">${esc(reason)}</p>` : '') + window.KinoViews.heroCopy(t);
  }
  const RETINT_MS = 260;
  const SWAP_OUT_MS = 220;   // the words leave before the next title's words arrive

  const hm = (m) => (m >= 60 ? tr('{x} h {x2}',{x:Math.floor(m / 60),x2:String(m % 60).padStart(2, '0')}) : tr('{m} min',{m}));

  /** What « Reprendre » says and plays for a title: the episode for a series, what is left for a film. */
  function resumeOf(t) {
    if (t.kind === 'serie') {
      const S = window.KinoSeries;
      const [s, e, p] = S.current(t);
      const ep = S.episode(t, s, e);
      return { img: still(t, s, e), label: `${tr('Saison {s}',{s})} · ${tr('épisode {e}',{e})}`, left: p ? tr('Il reste {x}',{x:hm(Math.max(1, Math.round(ep.mins * (1 - p))))}) : hm(ep.mins), p, attrs: ` data-season="${s}" data-ep="${e}"` };
    }
    return { img: backdrop(t), label: [t.year,esc(t.by)].filter(Boolean).join(' · '), left: tr('Il reste {x}',{x:hm(Math.round(t.mins * (1 - window.KinoData.progressOf(t))))}), p: window.KinoData.progressOf(t), attrs: '' };
  }

  function resumeCard(t) {
    const r = resumeOf(t);
    return `<li class="resume">
        <button class="resume-link" type="button" data-play="${t.id}"${r.attrs} data-id="${t.id}" data-focus aria-label="${r.p ? tr('Reprendre') : tr('Lire')} ${esc(t.title)}, ${r.label}, ${r.left}">
          <span class="resume-art"><img src="${r.img}" alt="" loading="lazy" decoding="async" width="640" height="360">
            <span class="ep-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></span></span>
          ${r.p ? `<span class="progress"><i style="--p:${r.p}"></i></span>` : ''}
          <span class="resume-name">${esc(t.title)}</span>
          <span class="resume-meta">${r.label} · ${r.left}</span>
        </button>
        <a class="resume-info" href="#/titre/${t.id}" data-focus aria-label="${tr('Plus d’infos sur {title}',{title:esc(t.title)})}">${tr('Infos')}</a>
      </li>`;
  }

  const wide = (id, title, items) => `<section class="shelf" aria-labelledby="row-${id}">
        <div class="shelf-head"><h2 class="shelf-title" id="row-${id}">${title}</h2></div>
        <ul class="track track--wide" role="list">${items.map(resumeCard).join('')}</ul></section>`;

  /** Every row the home page has to show today, in Kino's own order: { id, title, html }. */
  function build() {
    const V = window.KinoViews;
    const pool = window.KinoData.titles.filter(window.KinoRights.allowed);
    // « Reprendre » is the profile in use's: what it has started.
    const resume = { items: window.KinoData.titles.filter(window.KinoRights.allowed).filter((t) => window.KinoData.progressOf(t) > 0 || (t.kind === 'serie' && window.KinoSeries.current(t)[2] > 0)) };
    const away = window.KinoOthers?.started() || [];   // started at another Kino's
    // « À suivre »: the next episode of the series under way (real library only).
    const next = pool.filter((t) => t.live && window.KinoLibraryFacts.upNext(t));
    const {selection,dialog}=window.KinoPicks.picks(pool,[...resume.items,...next]);
    const featured=selection.length ? selection.map(p=>p.t) : pool.filter(t=>!t.demo).slice(0,5);
    const others = rows.filter(r=>r.id!=='resume' && r.id!=='tonight');
    const shelf = {id:'picks',title:selection.some(p=>p.score) ? tr('Pour toi') : tr('À découvrir'),items:featured};
    const cycles = window.KinoExplore.preview();
    const list = [
      (resume.items.length || away.length) && { id: 'resume', title: tr('Reprendre'), html: wide('resume', tr('Reprendre'), [...resume.items, ...away]) },
      next.length && { id: 'next', title: tr('À suivre'), html: wide('next', tr('À suivre'), next) },
      selection.length > 1 && { id: 'picks', title: shelf.title, html: V.shelf(shelf) },
      { id: 'programme', title: tr('Rétrospectives et cycles'), html: '<section class="programme" aria-label="'+tr('Rétrospectives et cycles')+'"></section>' },
      window.KinoRights.feature('tonight') && { id: 'tonight', title: tr('Pas d’idée pour ce soir ?'), html: window.KinoTonight.banner() },
      cycles && { id: 'cycles', title: tr('Doubles séances'), html: cycles },
      window.KinoOthers?.row(),
      ...others.map((r) => ({ id: 'row-' + r.id, title: r.title, html: V.shelf(r) })),
    ].filter(Boolean);
    return { featured, selection, dialog, list };
  }
  const sections = () => build().list.map(({ id, title }) => ({ id, title }));

  function page() {
    const { featured, selection, dialog, list } = build();
    if (window.KinoLive?.waiting && !window.KinoData.titles.length) return window.KinoLive.waiting();
    if (!featured.length) return {html:'<section class="page-head">'+tr('Aucun titre disponible pour ce profil.')+'</section>'};
    const html = `<section class="hero" aria-roledescription="carrousel" aria-label="${tr('À l’affiche')}">
        <div class="hero-art" aria-hidden="true"><div class="is-on" style="background-image:url('${backdrop(featured[0])}')"></div><div></div></div>
        <div class="hero-copy" data-hero>${copyFor(featured[0],selection)}</div>
        <div class="pick-tools"><div class="hero-dots"${featured.length > 1 ? '' : ' hidden'} role="group" aria-label="${tr('Choisir le titre à l’affiche')}">
          <button class="rotation" type="button" data-focus aria-label="${tr('Suspendre le défilement')}" title="${tr('Suspendre le défilement')}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>
          </button>
          ${featured.map((t, i) => `<button type="button" class="hero-dot" data-feature="${i}" data-focus aria-label="${esc(t.title)}" aria-pressed="${i === 0}"><i></i></button>`).join('')}
        </div>
        <button type="button" class="taste-trigger" data-focus data-tastes aria-haspopup="dialog">${tr('Mes goûts')}</button></div>
      </section>${dialog}
      ${window.KinoHomeOrder.apply(list).filter((r) => !r.hidden).map((r) => r.html).join('')}`;
    return { html, ambient: featured[0], mount: (view, setAmbient, signal) => mount(view, setAmbient, signal, featured, selection) };
  }

  function mount(view, setAmbient, signal, featured, selection) {
    window.KinoSharing?.home(view,signal);
    window.KinoPicks.mount(view,signal);
    window.KinoOthers?.home(view, signal);
    if (view.querySelector('.programme')) window.KinoProgramme.mount(view, window.KinoData.titles.filter(window.KinoRights.allowed));
    const hero = view.querySelector('.hero');
    const copy = hero.querySelector('[data-hero]');
    const arts = hero.querySelectorAll('.hero-art > div');
    let at = 0, layer = 0, swapTimer = 0, tintTimer = 0;
    signal?.addEventListener('abort', () => { clearTimeout(swapTimer); clearTimeout(tintTimer); });
    view.querySelector('[data-tonight]')?.addEventListener('click', (e) => window.KinoTonight.open(e.currentTarget), { signal });

    const rotation = hero.querySelector('.rotation');
    let paused = false, visible = true;
    function syncMotion() {
      const reduced = window.KinoSpring.reduced();
      rotation.hidden = reduced;
      const active = window.KinoCinema.shouldRotate(paused, reduced, visible && !document.hidden && !view.inert);
      hero.classList.toggle('still', !active);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncMotion();
    });
    observer.observe(hero);
    const settings = new MutationObserver(syncMotion);
    settings.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    settings.observe(view, { attributes: true, attributeFilter: ['inert'] });
    signal.addEventListener('abort', () => { observer.disconnect(); settings.disconnect(); });
    document.addEventListener('visibilitychange', syncMotion, {signal});
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', syncMotion, {signal});
    rotation.addEventListener('click', () => {
      paused = !paused;
      rotation.title = paused ? tr('Relancer le défilement') : tr('Suspendre le défilement');
      rotation.setAttribute('aria-label', rotation.title);
      rotation.querySelector('path').setAttribute('d', paused ? 'M6 3v18l15-9z' : 'M6 4h4v16H6zM14 4h4v16h-4z');
      syncMotion();
    }, {signal});
    syncMotion();

    function show(i) {
      const next = (i + featured.length) % featured.length;
      if (next === at) return;
      at = next;
      const t = featured[at];
      hero.querySelectorAll('.hero-dot').forEach((d, n) => d.setAttribute('aria-pressed', String(n === at)));
      layer = 1 - layer;
      arts[layer].style.backgroundImage = `url('${backdrop(t)}')`;
      arts[layer].classList.add('is-on');
      arts[1 - layer].classList.remove('is-on');
      setAmbient(t);
      copy.classList.add('is-leaving');
      clearTimeout(swapTimer);
      swapTimer = setTimeout(() => {
        copy.innerHTML = copyFor(t,selection);
        copy.classList.remove('is-leaving');
      }, window.KinoSpring.reduced() ? 0 : SWAP_OUT_MS);
    }

    // The active dot fills over a few seconds (CSS); when it is full, the next title comes. Hovering or focusing
    // the hero pauses the fill, so the title being read never changes under the eyes.
    hero.addEventListener('animationend', (e) => {
      if (e.animationName === 'dot-fill' && !hero.classList.contains('still')) show(at + 1);
    }, { signal });
    hero.querySelector('.hero-dots').addEventListener('click', (e) => {
      const d = e.target.closest('[data-feature]');
      if (d) show(Number(d.dataset.feature));
    }, { signal });

    // Cards retint the room after a short pause (no flicker while sweeping).
    const onCard = (e) => {
      const link = e.target.closest('.card-link, .resume-link');
      if (!link) return;
      clearTimeout(tintTimer);
      tintTimer = setTimeout(() => setAmbient(byId(link.dataset.id)), RETINT_MS);
    };
    view.addEventListener('focusin', onCard, { signal });
    view.addEventListener('pointerover', onCard, { signal });
    window.KinoDrag.enable(view, signal);
  }

  window.KinoHome = { page, sections };
})();
