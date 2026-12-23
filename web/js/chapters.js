// Kino v2 mockup: chapters in the player. Small gaps on the bar mark where each chapter starts; hovering the bar
// shows a still, the chapter's name and the time there; a « Chapitres » button opens a strip of stills to jump to one.
// On a server the chapters come from the file and the stills from the film itself (previews.js); the demo makes both up.
// API: window.KinoChapters = { of(dur, kind), at(list, pos), buttonHTML(), layersHTML(list, t, ep, dur), mount(root, get, seek), toggle(root, open?),
//   look(root, state, pos, holdMs?) }
(function () {
  'use strict';

  const { esc, still } = window.KinoArt;
  const FILM = [tr('Ouverture'), tr('La rencontre'), tr('Le départ'), tr('Premier tournant'), tr('La nuit'), tr('Face à face'), tr('Point de non-retour'), tr('Dénouement')];
  const EPISODE = [tr('Ouverture'), tr('Le problème'), tr('Tout se complique'), tr('Le choix'), tr('Dernière scène')];
  const CREDITS = tr('Générique de fin');
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="7" height="6" rx="1.5"/><rect x="14" y="5" width="7" height="6" rx="1.5"/><rect x="3" y="14" width="7" height="6" rx="1.5"/><rect x="14" y="14" width="7" height="6" rx="1.5"/></svg>';

  const clock = (s) => {
    s = Math.max(0, Math.round(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(r).padStart(2, '0')}`;
  };

  /** The chapters of something `dur` seconds long: uneven lengths, credits in the last 4 %. Pure. */
  function of(dur, kind) {
    const names = kind === 'serie' ? EPISODE : FILM;
    const body = dur * 0.96;
    const weights = names.map((_, i) => 1 + ((i * 37) % 5) / 6);
    const total = weights.reduce((a, b) => a + b, 0);
    let pos = 0;
    const list = names.map((name, i) => {
      const c = { n: i + 1, at: Math.round(pos), name };
      pos += (weights[i] / total) * body;
      return c;
    });
    return [...list, { n: list.length + 1, at: Math.round(body), name: CREDITS }];
  }

  /** The chapter playing at `pos`. Pure. */
  const at = (list, pos) => list.reduce((cur, c) => (c.at <= pos ? c : cur), list[0]);

  const pic = (t, ep, n) => (ep ? still(t, ep.season, ep.ep * 10 + n) : still(t, 1, n + 10));

  function buttonHTML() {
    return `<button class="round" type="button" data-p="chapters" data-focus aria-label="${tr('Chapitres')}" aria-expanded="false">${ICON}</button>`;
  }

  function layersHTML(list, t, ep, dur) {
    return {
      marks: `<div class="scrub-marks" aria-hidden="true">${list.slice(1).map((c) => `<i style="left:${((c.at / dur) * 100).toFixed(3)}%"></i>`).join('')}</div>
        <div class="scrub-peek" aria-hidden="true"><span class="scrub-peek-pic" hidden></span><b></b><span class="scrub-peek-time"></span></div>`,
      sheet: `<div class="chapters-sheet glass" role="dialog" aria-label="${tr('Chapitres')}" hidden>
          <p class="ambiance-title">${tr('Chapitres')}</p>
          <div class="chapters-strip">${list.map((c) => `<button type="button" class="chapter" data-chapter="${c.at}" data-focus>
            <span class="chapter-pic" style="background-image:url('${pic(t, ep, c.n)}')"><span class="chapter-time">${clock(c.at)}</span></span>
            <span class="chapter-name"><span class="chapter-n">${c.n}</span>${esc(c.name)}</span></button>`).join('')}</div>
        </div>`,
    };
  }

  function toggle(root, force, cur) {
    const sheet = root.querySelector('.chapters-sheet');
    const btn = root.querySelector('[data-p="chapters"]');
    const open = force ?? sheet.hidden;
    sheet.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (!open) return;
    sheet.querySelectorAll('[data-chapter]').forEach((b) => b.setAttribute('aria-current', String(Number(b.dataset.chapter) === cur?.at)));
    const here = sheet.querySelector('[aria-current="true"]') || sheet.querySelector('[data-chapter]');
    // Scroll only the strip (scrollIntoView would also slide the whole player sideways).
    const strip = sheet.querySelector('.chapters-strip');
    strip.scrollLeft = here.offsetLeft - (strip.clientWidth - here.offsetWidth) / 2;
    here.focus({ preventScroll: true });
  }

  /** Shows what is at `pos` above the bar: the picture, the chapter, the time. With holdMs it leaves by itself (keys, remote). */
  let hold = 0;
  function look(root, s, pos, holdMs) {
    const peek = root.querySelector('.scrub-peek');
    const el = peek.querySelector('.scrub-peek-pic');
    const c = at(s.chapters, pos);
    const width = root.querySelector('.scrub').clientWidth;
    el.hidden = Boolean(s.t.live && !s.previews);   // no picture of this film: better none than a made-up one
    if (s.previews) {
      el.style.aspectRatio = `${s.previews.width} / ${s.previews.height}`;
      window.KinoPreviews.paint(el, s.previews, pos);
    } else if (!s.t.live && c) el.style.backgroundImage = `url('${pic(s.t, s.ep, c.n)}')`;
    peek.querySelector('b').textContent = c?.name || '';
    peek.querySelector('.scrub-peek-time').textContent = clock(pos);
    peek.classList.toggle('is-film', Boolean(s.previews));
    const half = peek.offsetWidth / 2;
    peek.style.left = `${Math.min(width - half, Math.max(half, (pos / s.dur) * width))}px`;
    peek.classList.add('is-on');
    clearTimeout(hold);
    if (holdMs) hold = setTimeout(() => peek.classList.remove('is-on'), holdMs);
  }

  /** The strip's own pictures of the film, each asked when it comes into view (a sheet weighs about a megabyte). */
  function paintStrip(root, previews) {
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      seen.unobserve(e.target);
      window.KinoPreviews.paint(e.target, previews, Number(e.target.parentElement.dataset.chapter) + 2);   // a little after the cut
    }), { root: root.querySelector('.chapters-strip') });
    root.querySelectorAll('.chapter-pic').forEach((el) => seen.observe(el));
  }

  /** Hover preview on the bar and jumps from the strip. `get()` gives { t, ep, dur, chapters, previews }; `seek(seconds)`. */
  function mount(root, get, seek) {
    const scrub = root.querySelector('.scrub');
    const peek = root.querySelector('.scrub-peek');
    const sheet = root.querySelector('.chapters-sheet');

    const follow = (e) => {
      if (e.pointerType !== 'mouse' && !root.classList.contains('is-scrubbing')) return;
      const r = scrub.getBoundingClientRect();
      const s = get();
      look(root, s, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * s.dur);
    };
    const leave = () => peek.classList.remove('is-on');
    scrub.addEventListener('pointerdown', follow);
    scrub.addEventListener('pointermove', follow);
    scrub.addEventListener('pointerleave', leave);
    scrub.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });
    scrub.addEventListener('pointercancel', leave);
    if (get().previews) paintStrip(root, get().previews);

    sheet.addEventListener('click', (e) => {
      const b = e.target.closest('[data-chapter]');
      if (!b) return;
      seek(Number(b.dataset.chapter));
      toggle(root, false);
      root.querySelector('[data-p="chapters"]').focus({ preventScroll: true });
    });
  }

  window.KinoChapters = { of, at, buttonHTML, layersHTML, mount, toggle, look };
})();
