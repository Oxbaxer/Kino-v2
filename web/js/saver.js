// Kino v2 mockup: the screensaver. After some minutes without a touch (Ambiance › Écran de veille: 5 min, 15 min,
// never), the library's pictures pass slowly, each with its title, director and line, and the time in a corner.
// Any key, click or movement brings Kino back (that first touch does nothing else). Never during a film or an open
// window. Only titles the profile may see. Choice kept on this device (localStorage kino2.saver).
// API: window.KinoSaver = { show(), hide(), delayMs(value) }
(function () {
  'use strict';

  const { esc, backdrop } = window.KinoArt;
  const KEY = 'kino2.saver';
  const SLIDE_MS = 9000;
  const CHECK_MS = 5000;
  const GRACE_MS = 600;   // movements right after it shows are ignored (a hand leaving the mouse)

  /** Milliseconds before the screensaver shows, or Infinity. Pure. */
  const delayMs = (v) => (v === 'off' ? Infinity : Number(v) * 60000 || 5 * 60000);

  const choice = () => localStorage.getItem(KEY) || '5';
  let last = Date.now();
  let shownAt = 0;
  let running = false;    // not read from the page: a page in the background draws no frame, so its classes come late
  let slideTimer = 0;
  let clockTimer = 0;
  let order = [];
  let at = 0;
  let layer = 0;

  const el = () => document.getElementById('saver');
  const busy = () => document.documentElement.classList.contains('account-only') || !document.getElementById('player').hidden || window.KinoNativePlayer?.active() || document.querySelector('dialog[open]');

  function clock() {
    const d = new Date();
    el().querySelector('.saver-clock').textContent = tr('{x} h {x2}',{x:d.getHours(),x2:String(d.getMinutes()).padStart(2, '0')});
  }

  function slide() {
    if (document.hidden) return;
    const t = order[at % order.length];
    at += 1;
    layer = 1 - layer;
    const arts = el().querySelectorAll('.saver-art');
    arts[layer].style.backgroundImage = `url('${backdrop(t)}')`;
    arts[layer].classList.remove('is-on');
    void arts[layer].offsetWidth;   // restart the slow zoom
    arts[layer].classList.add('is-on');
    arts[1 - layer].classList.remove('is-on');
    const copy = el().querySelector('.saver-copy');
    copy.classList.remove('is-in');
    setTimeout(() => {
      copy.innerHTML = `<p class="saver-by">${[t.by && `${t.kind === 'serie' ? tr('Une série de') : tr('Un film de')} ${esc(t.by)}`, t.year].filter(Boolean).join(' · ')}</p>
        <p class="saver-title">${esc(t.title)}</p><p class="saver-line">${esc(t.line)}</p>`;
      copy.classList.add('is-in');
    }, el().classList.contains('is-on') ? 700 : 0);
  }

  function show() {
    if (!window.KinoRights.feature('screensaver') || running || document.hidden || busy()) return;
    const titles = window.KinoData.titles.filter(window.KinoRights.allowed);
    order = titles.map((t) => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map(([, t]) => t);
    at = 0;
    running = true;
    el().hidden = false;
    shownAt = Date.now();
    clock();
    slide();
    requestAnimationFrame(() => { if (running) el().classList.add('is-on'); });
    slideTimer = setInterval(slide, SLIDE_MS);
    clockTimer = setInterval(clock, 15000);
  }

  function hide() {
    if (!running) return;
    running = false;
    clearInterval(slideTimer);
    clearInterval(clockTimer);
    el().classList.remove('is-on');
    setTimeout(() => { if (!running) el().hidden = true; }, 500);
    last = Date.now();
  }

  function onActivity(e) {
    last = Date.now();
    if (el().hidden) return;
    if (Date.now() - shownAt < GRACE_MS && e.type === 'pointermove') return;
    // The touch that wakes Kino does nothing else.
    if (e.type !== 'pointermove') { e.preventDefault(); e.stopPropagation(); }
    hide();
  }

  function paintSetting() {
    document.querySelectorAll('[data-setting="saver"] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === choice())));
  }

  function init() {
    if (!el()) return;
    ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((type) => addEventListener(type, onActivity, { capture: true, passive: false }));
    el().addEventListener('click', (e) => { e.preventDefault(); hide(); });
    // Coming back to this page counts as being there.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) last = Date.now(); });
    // A film counts as being there: its end does not bring the screensaver at once.
    setInterval(() => { if (busy()) last = Date.now(); else if (Date.now() - last >= delayMs(choice())) show(); }, CHECK_MS);
    paintSetting();
    document.querySelector('[data-setting="saver"]')?.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) localStorage.setItem(KEY, b.dataset.value);
    });
    document.querySelector('[data-saver-try]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelector('[data-action="ambiance"]').click();   // close the popover first
      setTimeout(show, 250);
    });
  }

  window.KinoSaver = { show, hide, delayMs };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
