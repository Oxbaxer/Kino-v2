// Kino v2 mockup: chapters in the player. Small gaps on the bar mark where each chapter starts; hovering the bar
// shows a still, the chapter's name and the time there; a « Chapitres » button opens a strip of stills to jump to one.
// Chapters are made up from the length (a real server reads them from the file). Nothing is kept.
// API: window.KinoChapters = { of(dur, kind), at(list, pos), buttonHTML(), layersHTML(list, t, ep, dur), mount(root, get, seek), toggle(root, open?) }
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
        <div class="scrub-peek" aria-hidden="true"><span class="scrub-peek-pic"></span><b></b><span class="scrub-peek-time"></span></div>`,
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

  /** Hover preview on the bar and jumps from the strip. `get()` gives { t, ep, dur, chapters }; `seek(seconds)`. */
  function mount(root, get, seek) {
    const scrub = root.querySelector('.scrub');
    const peek = root.querySelector('.scrub-peek');
    const sheet = root.querySelector('.chapters-sheet');

    scrub.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const s = get();
      const r = scrub.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const c = at(s.chapters, x * s.dur);
      peek.style.left = `${Math.min(r.width - 90, Math.max(90, x * r.width))}px`;
      peek.querySelector('.scrub-peek-pic').style.backgroundImage = `url('${pic(s.t, s.ep, c.n)}')`;
      peek.querySelector('b').textContent = c.name;
      peek.querySelector('.scrub-peek-time').textContent = clock(x * s.dur);
      peek.classList.add('is-on');
    });
    scrub.addEventListener('pointerleave', () => peek.classList.remove('is-on'));

    sheet.addEventListener('click', (e) => {
      const b = e.target.closest('[data-chapter]');
      if (!b) return;
      seek(Number(b.dataset.chapter));
      toggle(root, false);
      root.querySelector('[data-p="chapters"]').focus({ preventScroll: true });
    });
  }

  window.KinoChapters = { of, at, buttonHTML, layersHTML, mount, toggle };
})();
