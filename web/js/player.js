// Kino v2 mockup: the player. The « film » is the title's backdrop slowly moving; the point is the chrome:
// one floating glass dock, controls that fade away when you watch, a sheet for audio and subtitles.
// API: window.KinoPlayer = { open(id), close() }
(function () {
  'use strict';

  const { byId } = window.KinoData;
  const { backdrop, esc } = window.KinoArt;
  const root = document.getElementById('player');
  const IDLE_MS = 2600;
  let state = null;

  const clock = (s) => {
    s = Math.max(0, Math.round(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(r).padStart(2, '0')}`;
  };

  const ICON = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z"/></svg>',
    rw: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-family="system-ui">10</text></svg>',
    ff: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-family="system-ui">10</text></svg>',
    subs: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 13h4M13 13h4M7 16h7"/></svg>',
  };

  function html(t) {
    return `<div class="film" style="background-image:url('${backdrop(t)}')"></div>
      <div class="film-shade"></div>
      <div class="player-top">
        <button class="round glass" type="button" data-p="close" data-focus aria-label="Retour">${ICON.back}</button>
        <div class="player-title"><p>${t.kind === 'serie' ? 'Saison 1 · Épisode 1' : esc(t.by)}</p><h2>${esc(t.title)}</h2></div>
      </div>
      <p class="subtitle" aria-live="off"></p>
      <div class="player-dock glass glass--refract">
        <div class="scrub" data-p="scrub" role="slider" tabindex="0" aria-label="Position" aria-valuemin="0">
          <div class="scrub-rail"><i class="scrub-buffer"></i><i class="scrub-fill"></i></div><span class="scrub-knob"></span>
          <span class="scrub-tip"></span>
        </div>
        <div class="dock-row">
          <span class="time" data-el="now">0:00</span>
          <div class="dock-center">
            <button class="round" type="button" data-p="rw" data-focus aria-label="Reculer de 10 secondes">${ICON.rw}</button>
            <button class="round round--big" type="button" data-p="toggle" data-focus aria-label="Pause">${ICON.pause}</button>
            <button class="round" type="button" data-p="ff" data-focus aria-label="Avancer de 10 secondes">${ICON.ff}</button>
          </div>
          <div class="dock-end">
            <span class="time" data-el="end"></span>
            <button class="round" type="button" data-p="sheet" data-focus aria-label="Audio et sous-titres" aria-expanded="false">${ICON.subs}</button>
          </div>
        </div>
      </div>
      <div class="sheet glass" hidden>
        <div><p class="ambiance-title">Audio</p>
          <div class="sheet-list" data-group="audio"><button type="button" data-focus aria-pressed="true">Français · 5.1</button><button type="button" data-focus aria-pressed="false">Version originale · Atmos</button></div></div>
        <div><p class="ambiance-title">Sous-titres</p>
          <div class="sheet-list" data-group="subs"><button type="button" data-focus aria-pressed="false">Aucun</button><button type="button" data-focus aria-pressed="true">Français</button><button type="button" data-focus aria-pressed="false">Français · forcés</button></div></div>
      </div>`;
  }

  const LINES = ['…', 'Tu entends ?', 'Ce n’est que la pluie.', 'Non. Écoute mieux.', 'Il est déjà trop tard pour partir.', 'Alors restons.'];

  function render() {
    if (!state) return;
    const { t, pos, dur, playing } = state;
    const p = pos / dur;
    root.querySelector('.player-dock').style.setProperty('--pos', p.toFixed(4));
    root.querySelector('[data-el="now"]').textContent = clock(pos);
    const end = new Date(Date.now() + (dur - pos) * 1000);
    root.querySelector('[data-el="end"]').textContent = `Fin à ${end.getHours()} h ${String(end.getMinutes()).padStart(2, '0')}`;
    const scrub = root.querySelector('.scrub');
    scrub.setAttribute('aria-valuemax', String(Math.round(dur)));
    scrub.setAttribute('aria-valuenow', String(Math.round(pos)));
    scrub.setAttribute('aria-valuetext', clock(pos));
    const toggle = root.querySelector('[data-p="toggle"]');
    toggle.innerHTML = playing ? ICON.pause : ICON.play;
    toggle.setAttribute('aria-label', playing ? 'Pause' : 'Lecture');
    root.classList.toggle('is-paused', !playing);
    const subsOn = root.querySelector('[data-group="subs"] [aria-pressed="true"]')?.textContent !== 'Aucun';
    root.querySelector('.subtitle').textContent = subsOn ? LINES[Math.floor(pos / 4) % LINES.length] : '';
    root.querySelector('.subtitle').hidden = !subsOn;
    void t;
  }

  function tick(now) {
    if (!state) return;
    if (state.playing) state.pos = Math.min(state.dur, state.pos + (now - state.last) / 1000);
    state.last = now;
    render();
    state.raf = requestAnimationFrame(tick);
  }

  /** Controls show on any movement and fade away while the film plays (never while a sheet is open). */
  function wake() {
    if (!state) return;
    root.classList.remove('is-idle');
    clearTimeout(state.idle);
    state.idle = setTimeout(() => {
      if (state?.playing && root.querySelector('.sheet').hidden) root.classList.add('is-idle');
    }, IDLE_MS);
  }

  function seekBy(s) { state.pos = Math.min(state.dur, Math.max(0, state.pos + s)); flash(s > 0 ? '+10 s' : '−10 s'); render(); }
  function flash(text) {
    const tip = root.querySelector('.scrub-tip');
    tip.textContent = text;
    tip.classList.remove('is-on'); void tip.offsetWidth; tip.classList.add('is-on');
  }

  function bind() {
    root.addEventListener('pointermove', wake);
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]');
      wake();
      if (!b) { if (e.target.closest('.film, .film-shade')) toggle(); return; }
      const act = b.dataset.p;
      if (act === 'close') close();
      if (act === 'toggle') toggle();
      if (act === 'rw') seekBy(-10);
      if (act === 'ff') seekBy(10);
      if (act === 'sheet') toggleSheet();
    });
    root.querySelectorAll('.sheet-list').forEach((g) => g.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      g.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      render();
    }));
    const scrub = root.querySelector('.scrub');
    const seekTo = (e) => {
      const r = scrub.getBoundingClientRect();
      state.pos = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * state.dur;
      render();
    };
    scrub.addEventListener('pointerdown', (e) => {
      scrub.setPointerCapture(e.pointerId); root.classList.add('is-scrubbing'); seekTo(e);
      const move = (ev) => seekTo(ev);
      const up = () => { root.classList.remove('is-scrubbing'); scrub.removeEventListener('pointermove', move); scrub.removeEventListener('pointerup', up); };
      scrub.addEventListener('pointermove', move); scrub.addEventListener('pointerup', up); scrub.addEventListener('pointercancel', up, { once: true });
    });
    scrub.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.stopPropagation(); e.preventDefault(); seekBy(e.key === 'ArrowLeft' ? -10 : 10); }
    });
  }

  function toggle() { state.playing = !state.playing; wake(); render(); }
  function toggleSheet() {
    const sheet = root.querySelector('.sheet');
    sheet.hidden = !sheet.hidden;
    root.querySelector('[data-p="sheet"]').setAttribute('aria-expanded', String(!sheet.hidden));
    if (!sheet.hidden) sheet.querySelector('button')?.focus();
    wake();
  }

  function onKey(e) {
    if (!state) return;
    wake();
    if (e.target.matches?.('input, textarea')) return;
    if (e.key === 'Escape' || e.key === 'Backspace') {
      e.preventDefault();
      const sheet = root.querySelector('.sheet');
      if (!sheet.hidden) toggleSheet(); else close();
    } else if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
  }

  function open(id) {
    const t = byId(id);
    if (!t) return;
    const dur = t.mins * 60;
    state = { t, dur, pos: (t.progress || 0) * dur, playing: true, last: performance.now(), raf: 0, idle: 0, back: document.activeElement };
    root.innerHTML = html(t);
    root.hidden = false;
    document.documentElement.classList.add('player-open');
    document.querySelectorAll('body > :not(#player):not(.grain):not(script):not(svg)').forEach((el) => { el.inert = true; });
    bind();
    render();
    root.querySelector('[data-p="toggle"]').focus({ preventScroll: true });
    state.raf = requestAnimationFrame(tick);
    document.addEventListener('keydown', onKey, true);
    wake();
  }

  function close() {
    if (!state) return;
    cancelAnimationFrame(state.raf);
    clearTimeout(state.idle);
    const back = state.back;
    state = null;
    document.removeEventListener('keydown', onKey, true);
    document.querySelectorAll('[inert]').forEach((el) => { el.inert = false; });
    root.classList.add('is-leaving');
    setTimeout(() => {
      root.hidden = true;
      root.classList.remove('is-leaving', 'is-idle', 'is-paused');
      root.innerHTML = '';
      document.documentElement.classList.remove('player-open');
      back?.focus?.({ preventScroll: true });
    }, 260);
  }

  window.KinoPlayer = { open, close };
})();
