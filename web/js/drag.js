// Kino v2 mockup: dragging a shelf with the mouse. The row follows the hand, then glides to rest exactly on a
// poster with a spring of our own. The browser's snapping is off during the whole gesture and comes back only once
// the row sits on a snap point, so it never jumps.
// API: window.KinoDrag = { enable(root, signal), snapTarget(points, projected, max) }
(function () {
  'use strict';

  const THRESHOLD_PX = 6;      // movement before a press becomes a drag
  const FLING_MS = 260;        // how far a release carries: speed × this
  const SAMPLE_MS = 90;        // speed is measured over the last moments of the gesture

  /** The snap point closest to where the gesture would carry the row, within the scrollable range. */
  function snapTarget(points, projected, max) {
    const clamped = Math.min(max, Math.max(0, projected));
    const places = points.filter((p) => p < max).concat(max);   // the end of a row is a resting place too
    return places.reduce((best, p) => (Math.abs(p - clamped) < Math.abs(best - clamped) ? p : best), 0);
  }

  /** scrollLeft at which each item sits at the start of the row (where CSS snapping would put it). */
  function snapPoints(track) {
    const pad = parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;
    const origin = track.getBoundingClientRect().left - track.scrollLeft;
    return [...track.children].map((el) => Math.round(el.getBoundingClientRect().left - origin - pad));
  }

  /** Critically damped glide from here to `to`; returns a function that stops it. */
  function glide(track, to, velocity, done) {
    const from = track.scrollLeft;
    const distance = to - from;
    if (Math.abs(distance) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off') {
      track.scrollLeft = to;
      done();
      return () => {};
    }
    // Spring x(t) = 1 - (1 + w t - v0 t) e^(-w t), with the release speed carried in (v0, normalised to the distance).
    const w = 14;
    // px/ms of the hand → share of the distance per second; capped so the row never flies past its poster.
    const v0 = Math.max(-2 * w, Math.min(w, (-velocity * 1000) / distance));
    // The spring's own clock: it starts at the first frame (a frame's timestamp can be earlier than the
    // release) and moves at most MAX_STEP_S per frame, so a slow or dropped frame slows the glide down
    // instead of making the row jump.
    const MAX_STEP_S = 1 / 30;
    let t = 0, last = null;
    let raf = 0;
    const step = (now) => {
      if (last !== null) t += Math.min(MAX_STEP_S, Math.max(0, (now - last) / 1000));
      last = now;
      const x = 1 - (1 + (w - v0) * t) * Math.exp(-w * t);
      track.scrollLeft = from + distance * x;
      const speed = Math.exp(-w * t) * (v0 + w * (w - v0) * t);   // dx/dt
      const resting = Math.abs(1 - x) < 0.002 && Math.abs(speed) < 0.05;
      if (t < 1.5 && !resting) raf = requestAnimationFrame(step);
      else { track.scrollLeft = to; done(); }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }

  function enableTrack(track, signal) {
    let down = false, moved = false, x0 = 0, left0 = 0, samples = [], stop = () => {};
    const release = () => { track.style.scrollSnapType = ''; track.classList.remove('is-dragging'); };

    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      stop();                                  // a new grab catches a gliding row where it is
      down = true; moved = false; x0 = e.clientX; left0 = track.scrollLeft;
      samples = [[performance.now(), e.clientX]];
    }, { signal });

    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) > THRESHOLD_PX) {
        moved = true;
        track.style.scrollSnapType = 'none';
        track.classList.add('is-dragging');
      }
      if (!moved) return;
      const now = performance.now();
      samples.push([now, e.clientX]);
      while (samples.length > 2 && now - samples[0][0] > SAMPLE_MS) samples.shift();
      track.scrollLeft = left0 - dx;
    }, { signal });

    window.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      if (!moved) return;
      const now = performance.now();
      const [t1, x1] = samples[0], [t2, x2] = samples[samples.length - 1];
      const velocity = now - t2 > SAMPLE_MS ? 0 : (x2 - x1) / Math.max(16, t2 - t1);   // a pause before letting go = no fling
      const max = track.scrollWidth - track.clientWidth;
      const to = snapTarget(snapPoints(track), track.scrollLeft - velocity * FLING_MS, max);
      stop = glide(track, to, velocity, release);
    }, { signal });

    // A wheel or a key while gliding: hand the row back to the browser at once.
    track.addEventListener('wheel', () => { stop(); release(); }, { passive: true, signal });
    track.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, { capture: true, signal });
    track.addEventListener('dragstart', (e) => e.preventDefault(), { signal });
  }

  const enable = (root, signal) => root.querySelectorAll('.track').forEach((t) => enableTrack(t, signal));

  window.KinoDrag = { enable, snapTarget };
})();
