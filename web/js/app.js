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
  function route() {
    const [, page, id] = (location.hash || '#/').split('/');
    const V = window.KinoViews;
    if (page === 'titre') return { tab: null, ...V.detail(id) };
    if (page === 'films') return { tab: 'films', ...V.grid('film') };
    if (page === 'series') return { tab: 'series', ...V.grid('serie') };
    if (page === 'liste') return { tab: 'liste', ...V.list() };
    return { tab: 'home', ...V.home() };
  }

  let lastCard = null;
  let pageAbort = null;   // listeners a page adds to window/document end with the page   // the poster clicked, so it can morph into the title page
  function render() {
    const next = route();
    const swap = () => {
      document.querySelectorAll('[style*="hero-poster"]').forEach((el) => { el.style.viewTransitionName = ''; });
      pageAbort?.abort();
      pageAbort = new AbortController();
      const keepFocus = !view.contains(document.activeElement) && document.activeElement !== document.body;
      view.innerHTML = next.html;
      window.scrollTo(0, 0);
      next.mount?.(view, setAmbient, pageAbort.signal);
      setAmbient(next.ambient);
      setTab(next.tab);
      mountSegmented(view);
      if (!keepFocus) view.focus({ preventScroll: true });
    };
    if (document.startViewTransition && !reduced() && view.childElementCount) {
      if (lastCard) {   // one element may carry the name: the old page's own poster steps aside
        view.querySelector('.detail-poster')?.style.setProperty('view-transition-name', 'none');
        lastCard.style.viewTransitionName = 'hero-poster';
      }
      document.startViewTransition(swap).finished.finally(() => { lastCard = null; });
    } else swap();
  }

  document.addEventListener('click', (e) => {
    const card = e.target.closest('.card-link');
    if (card) lastCard = card.querySelector('.card-art');
    const play = e.target.closest('[data-play]');
    if (play) window.KinoPlayer.open(play.dataset.play, play.dataset.season ? { season: +play.dataset.season, ep: +play.dataset.ep } : {});
    const act = e.target.closest('[data-action]')?.dataset.action;
    if (act === 'search') window.KinoSearch.open();
    if (act === 'ambiance') toggleAmbiance();
  });
  addEventListener('hashchange', render);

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

  /** Low-power devices (TV boxes, few cores, data saver) start with opaque glass and reduced motion. */
  function defaults() {
    const weak = (navigator.hardwareConcurrency || 8) <= 2 || navigator.connection?.saveData || /Android TV|AFT|BRAVIA|GoogleTV|KinoTV/i.test(navigator.userAgent);
    const glass = localStorage.getItem('kino2.glass') || (weak || matchMedia('(prefers-reduced-transparency: reduce)').matches ? 'opaque' : 'leger');
    const motion = localStorage.getItem('kino2.motion') || (weak || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on');
    setGlass(glass);
    setMotion(motion);
    pop.querySelectorAll('.segmented').forEach((seg) => {
      const value = seg.dataset.setting === 'glass' ? glass : motion;
      seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === value)));
    });
    // Real refraction needs an SVG filter inside backdrop-filter: Chromium only.
    const probe = document.createElement('div');
    probe.style.backdropFilter = 'url(#kino-refract)';
    if (probe.style.backdropFilter && /Chrome\//.test(navigator.userAgent)) html.classList.add('can-refract');
  }

  // ---------- Specular light: glass catches the pointer ----------
  let raf = 0;
  document.addEventListener('pointermove', (e) => {
    if (raf || e.pointerType !== 'mouse') return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const glass = e.target.closest?.('.glass');
      if (!glass) return;
      const r = glass.getBoundingClientRect();
      glass.style.setProperty('--mx', `${e.clientX - r.left}px`);
      glass.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  defaults();
  mountSegmented(pop);
  render();
  setAmbient(byId('bladerunner'));
  // Fonts change the width of the menu items: place the lens again once they are in.
  document.fonts?.ready.then(() => dispatchEvent(new Event('resize')));
})();
