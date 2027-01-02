// Kino v2 mockup: the conductor. Hash router with View Transitions, the room's colour, the menu lens,
// the ambiance settings (glass tier, motion) and the specular light that follows the pointer.
(function () {
  'use strict';

  const { byId } = window.KinoData;
  const { backdrop } = window.KinoArt;
  const view = document.getElementById('view');
  const html = document.documentElement;
  const reduced = () => window.KinoSpring.reduced();

  // ---------- The room ----------
  let layer = 0;
  let current = null;
  function setAmbient(t) {
    if (!t || t === current) return;
    current = t;
    html.style.setProperty('--amb', t.palette[2]);
    html.style.setProperty('--amb2', t.palette[0]);
    const arts = document.querySelectorAll('.ambient-art');
    layer = 1 - layer;
    arts[layer].style.backgroundImage = `url("${backdrop(t)}")`;
    arts[layer].classList.add('is-on');
    arts[1 - layer].classList.remove('is-on');
  }

  // ---------- Router ----------
  /** A part of the address, decoded; a malformed one (« % ») is kept as it is. */
  function safeDecode(part) {
    try { return decodeURIComponent(part); } catch { return part; }
  }

  function route() {
    const [, page, id, sub] = (location.hash || '#/').split('/');
    const V = window.KinoViews;
    if(window.KinoLive){
      if(window.KinoLive.offline)return {tab:null,...window.KinoCopies.page()};
      const a=window.KinoLive.access;
      if(page==='profils')return {tab:null,...window.KinoAccount.profile()};
      if((page==='telecharges'&&!a.download)||(page==='journal'&&!a.journal)||(page==='souhaits'&&!a.ask))
        return {tab:null,...window.KinoAccount.profile()};
    }
    const far = page === 'titre' && window.KinoLive && window.KinoFar?.parse(id);
    if (far && window.KinoOthers.on) return { tab: null, ...window.KinoOthers.page(far.kino, far.id) };
    if (page === 'titre') return { tab: null, titleId: id, ...V.detail(id) };
    if (page === 'ailleurs' && window.KinoOthers.on) return { tab: null, ...window.KinoOthers.page(id, sub || '') };
    if (page === 'liens') return { tab: 'films', ...window.KinoLinks.page(id, safeDecode(sub || '')) };
    if (page === 'explorer') return { tab: 'films', ...window.KinoExplore.page(id, safeDecode(sub || '')) };
    if (page === 'films') return { tab: 'films', ...V.grid('film') };
    if (page === 'series') return { tab: 'series', ...V.grid('serie') };
    if (page === 'liste') return { tab: 'liste', ...V.list() };
    if (page === 'journal') return { tab: 'liste', ...window.KinoJournal.page() };
    if (page === 'preferences') return { tab: null, ...window.KinoPrefs.page() };
    if (page === 'telecharges') return { tab: 'liste', ...(window.KinoLive?window.KinoCopies.page():window.KinoOffline.page()) };
    if (page === 'profils') return { tab: null, ...window.KinoProfiles.page() };
    if (page === 'serveur' || (window.KinoLive && page === 'admin')) {
      if (!window.KinoRights.isAdmin()) return { tab: null, ...window.KinoAdmin.locked() };
      if(window.KinoLive) return {tab:null,...window.KinoLive.page(id)};
      return { tab: null, ...(id === 'personnes' ? window.KinoAdminPeople.page() : id === 'reglages' ? window.KinoAdminSettings.page() : window.KinoAdmin.page()) };
    }
    if (page === 'souhaits') return { tab: 'souhaits', ...window.KinoWishes.page(id || '', safeDecode(sub || '')) };
    return { tab: 'home', ...V.home() };
  }

  let lastCard = null;    // the poster clicked, so it can morph into the title page
  let shownTitle = null;  // the title page on screen, so leaving it can morph back into its poster
  let pageAbort = null;   // listeners a page adds to window/document end with the page
  const clearPosterNames = () => document.querySelectorAll('[style*="hero-poster"]').forEach((el) => { el.style.viewTransitionName = ''; });

  /** The poster of `id` on the new page, if it is on screen: the title page's poster flies back into it. */
  function nameReturnPoster(id) {
    const art = id && view.querySelector(`.card-link[data-id="${CSS.escape(id)}"] .card-art`);
    if (!art) return;
    const r = art.getBoundingClientRect();
    if (r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) art.style.viewTransitionName = 'hero-poster';
  }

  let renderSeq = 0;   // a newer navigation wins: a swap left over from an interrupted transition does nothing
  function render() {
    if(window.KinoLive && (!window.KinoLive.ready || window.KinoAccount.entry(location.hash,true)!=='app' || html.classList.contains('account-only'))) return;
    const seq = ++renderSeq;
    const next = route();
    const leaving = shownTitle;
    const morphIn = Boolean(lastCard?.isConnected);
    const swap = () => {
      if (seq !== renderSeq) return;
      clearPosterNames();
      pageAbort?.abort();
      pageAbort = new AbortController();
      const keepFocus = !view.contains(document.activeElement) && document.activeElement !== document.body;
      view.innerHTML = next.html;
      window.scrollTo(0, 0);
      next.mount?.(view, setAmbient, pageAbort.signal);
      const restored = window.KinoPosition.restore();
      shownTitle = next.titleId || null;
      if (animated && !morphIn && !next.titleId) nameReturnPoster(leaving);
      setAmbient(next.ambient);
      setTab(next.tab);
      // A profile just chosen: its circle flies into the dock's avatar.
      if (window.KinoProfiles.takeMorph() && animated) document.querySelector('.dock .avatar').style.viewTransitionName = 'me-avatar';
      window.KinoProfiles.paintDock();
      mountSegmented(view);
      // On a TV the focus lands on the page's first control, so the remote works at once.
      if (!restored && (!keepFocus || html.dataset.screen === 'tv') && !(html.dataset.screen === 'tv' && window.KinoFocus.first(view))) view.focus({ preventScroll: true });
    };
    const animated = Boolean(document.startViewTransition && !reduced() && view.childElementCount);
    if (animated) {
      if (morphIn) {   // one element may carry the name: the old page's own poster steps aside
        view.querySelector('.detail-poster')?.style.setProperty('view-transition-name', 'none');
        lastCard.style.viewTransitionName = 'hero-poster';
      }
      const vt = document.startViewTransition(swap);
      vt.ready.catch(() => {});   // a skipped transition still swaps the page
      vt.finished.finally(() => {
        lastCard = null;
        clearPosterNames();
        document.querySelector('.dock .avatar').style.viewTransitionName = '';
      });
    } else swap();
  }

  document.addEventListener('click', (e) => {
    const card = e.target.closest('.card-link');
    if (card?.matches('a')) lastCard = card.querySelector('.card-art');   // a catalogue card opens a sheet, not a page
    const keep=e.target.closest('[data-keep]');
    if(keep){window.KinoCopies.choose(byId(keep.dataset.keep),keep);return;}
    const together = e.target.closest('[data-together]');
    if (together) { (window.KinoLive?window.KinoSharing.together:window.KinoTogether.open)(byId(together.dataset.together), together); return; }
    const trailer = e.target.closest('[data-trailer]');
    if (trailer) { window.KinoPlayer.open(trailer.dataset.trailer, { trailer: true }); return; }
    const play = e.target.closest('[data-play]');
    if (play) window.KinoPlayer.open(play.dataset.play, { ...(play.hasAttribute('data-restart') && { restart: true }), ...(play.dataset.season && { season: +play.dataset.season, ep: +play.dataset.ep }) });
    const act = e.target.closest('[data-action]')?.dataset.action;
    if (act === 'search') window.KinoSearch.open();
    if (act === 'ambiance') toggleAmbiance();
  });
  // Tabs that are pages (Serveur | Personnes): read before the tab's own lens marks it pressed.
  document.addEventListener('click', (e) => {
    const go = e.target.closest('.admin-tabs [data-goto]');
    if (go && go.getAttribute('aria-pressed') !== 'true') location.hash = go.dataset.goto;
  }, true);
  addEventListener('hashchange', render);
  addEventListener('kino:tastes', () => { if (!location.hash || location.hash === '#/') render(); });

  // ---------- Lenses: one glass pill that slides to the chosen item ----------
  function placeLens(lens, target) {
    if (!lens || !target) return;
    lens.style.setProperty('--lens-x', `${target.offsetLeft}px`);
    lens.style.setProperty('--lens-w', `${target.offsetWidth}px`);
  }
  function setTab(tab) {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach((t) => (t.dataset.tab === tab ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current')));
    const active = [...tabs].find((t) => t.dataset.tab === tab);
    const lens = document.querySelector('.tabs-lens');
    lens.style.opacity = active ? '1' : '0';
    placeLens(lens, active);
  }
  function mountSegmented(scope) {
    scope.querySelectorAll('.segmented').forEach((seg) => {
      const lens = seg.querySelector('.segmented-lens');
      const pick = (b) => {
        seg.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
        placeLens(lens, b);
      };
      placeLens(lens, seg.querySelector('[aria-pressed="true"]'));
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        pick(b);
        if (seg.dataset.setting === 'glass') setGlass(b.dataset.value);
        if (seg.dataset.setting === 'motion') setMotion(b.dataset.value);
        if (seg.dataset.setting === 'screen') setScreen(b.dataset.value);
        if (seg.dataset.setting === 'text' || seg.dataset.setting === 'contrast') setReading(seg.dataset.setting, b.dataset.value);
      });
    });
  }
  addEventListener('resize', () => {
    setTab(document.querySelector('.tab[aria-current]')?.dataset.tab);
    document.querySelectorAll('.segmented').forEach((s) => placeLens(s.querySelector('.segmented-lens'), s.querySelector('[aria-pressed="true"]')));
  });

  // ---------- Ambiance: glass tier and motion, remembered on this device ----------
  const pop = document.getElementById('ambiance');
  const ambBtn = document.querySelector('[data-action="ambiance"]');
  function toggleAmbiance(force) {
    const open = force ?? pop.hidden;
    pop.hidden = !open;
    ambBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      pop.querySelectorAll('.segmented').forEach((s) => placeLens(s.querySelector('.segmented-lens'), s.querySelector('[aria-pressed="true"]')));
      pop.querySelector('[aria-pressed="true"]')?.focus();
    }
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { toggleAmbiance(false); ambBtn.focus(); } });
  document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !pop.contains(e.target) && !ambBtn.contains(e.target)) toggleAmbiance(false); });

  function setGlass(tier) {
    html.dataset.glass = tier;
    localStorage.setItem('kino2.glass', tier);
  }
  function setMotion(mode) {
    html.dataset.motion = mode;
    localStorage.setItem('kino2.motion', mode);
  }
  /** « Télé »: larger, focus only, for a remote at three metres (tv.css). The lens and shelves are measured again. */
  /** Reading comfort (read.css): larger text, stronger contrast. */
  function setReading(kind, value) {
    html.dataset[kind] = value;
    localStorage.setItem(`kino2.${kind}`, value);
    requestAnimationFrame(() => dispatchEvent(new Event('resize')));   // shelves and the top bar measure again
  }

  function setScreen(mode) {
    html.dataset.screen = mode;
    localStorage.setItem('kino2.screen', mode);
    requestAnimationFrame(() => dispatchEvent(new Event('resize')));
  }

  /** Low-power devices (TV boxes, few cores, data saver) start with opaque glass and reduced motion. */
  function defaults() {
    const weak = (navigator.hardwareConcurrency || 8) <= 2 || navigator.connection?.saveData || /Android TV|AFT|BRAVIA|GoogleTV|KinoTV/i.test(navigator.userAgent);
    const glass = localStorage.getItem('kino2.glass') || (weak || matchMedia('(prefers-reduced-transparency: reduce)').matches ? 'opaque' : 'leger');
    const motion = localStorage.getItem('kino2.motion') || (weak || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
    const tvBox = /Android TV|AFT|BRAVIA|GoogleTV|KinoTV|SMART-TV|Tizen|Web0S/i.test(navigator.userAgent);
    const screen = localStorage.getItem('kino2.screen') || (tvBox ? 'tv' : 'desk');
    setGlass(glass);
    setMotion(motion);
    html.dataset.screen = screen;
    const text = localStorage.getItem('kino2.text') || 'normal';
    const contrast = localStorage.getItem('kino2.contrast') || (matchMedia('(prefers-contrast: more)').matches ? 'high' : 'normal');
    html.dataset.text = text;
    html.dataset.contrast = contrast;
    pop.querySelectorAll('.segmented').forEach((seg) => {
      const value = { glass, motion, screen, saver: localStorage.getItem('kino2.saver') || '5', text, contrast }[seg.dataset.setting];
      seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === value)));
    });
    // Real refraction needs an SVG filter inside backdrop-filter: Chromium only.
    const probe = document.createElement('div');
    probe.style.backdropFilter = 'url(#kino-refract)';
    if (probe.style.backdropFilter && /Chrome\//.test(navigator.userAgent)) html.classList.add('can-refract');
  }

  // ---------- Specular light: glass catches the pointer, and lets it go when the pointer leaves ----------
  let raf = 0;
  let lit = null;
  // Content tiles (glass.css) stay unlit: repainting the light over them left stripes.
  const LIT_GLASS = '.glass:not(:is(.entry, .journal-stat, .journal-note, .admin-card, .person, .invite, .request, .offline-row, .offline-space, .tonight-banner))';
  const unlight = () => { lit?.classList.remove('is-lit'); lit = null; };
  document.addEventListener('pointermove', (e) => {
    if (raf || e.pointerType !== 'mouse') return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const glass = e.target.isConnected ? e.target.closest?.(LIT_GLASS) : null;
      if (glass !== lit) { unlight(); if (glass) { lit = glass; glass.classList.add('is-lit'); } }
      if (!glass) return;
      const r = glass.getBoundingClientRect();
      glass.style.setProperty('--mx', `${e.clientX - r.left}px`);
      glass.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });
  document.addEventListener('pointerout', (e) => {   // leaving a glass for something that is not inside it
    if (lit && !lit.contains(e.relatedTarget)) unlight();
  });
  document.documentElement.addEventListener('pointerleave', unlight);   // out of the window
  addEventListener('blur', unlight);

  defaults();
  mountSegmented(pop);
  if(window.KinoLive){
    window.KinoLive.segmented=mountSegmented;   // pages filled later place their own lenses
    const account=window.KinoAccount;
    const requested=location.hash;
    const target=account.entry(requested,true);
    const mode=()=>account.entry(location.hash,window.KinoLive.ready);
    addEventListener('hashchange',()=>{
      if(html.classList.contains('account-only')||mode()!=='app')location.reload();
    });
    view.innerHTML='<section class="page-head">'+tr('Ouverture de ta bibliothèque…')+'</section>';
    window.KinoLive.load({identityOnly:target!=='app'}).then(()=>{
      if(requested!==location.hash)return location.reload();
      if(target!=='app')return account.show(view,target);
      window.KinoOthers.start();
      render();
    }).catch(err=>{
      if((err.kind==='network'||(err.kind==='server'&&/50[234]/.test(err.message)))&&target==='app'&&window.KinoCopies.restore()){render();return;}
      if(err.kind==='auth'||err.message==='auth')return account.show(view,account.entry(location.hash,false));
      view.innerHTML='<section class="profiles"><h1 class="profiles-title">'+tr('Bibliothèque indisponible')+'</h1><a class="btn glass glass--prime" href="/">'+tr('Réessayer')+'</a></section>';
    });
    addEventListener('kino:refreshed',render);
  }else{
    render();
    setAmbient(byId('bladerunner'));
  }
  // Fonts change the width of the menu items: place the lens again once they are in.
  document.fonts?.ready.then(() => dispatchEvent(new Event('resize')));
})();
