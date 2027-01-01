// Tests of the screensaver's pace (web/js/saver.js). node --test tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/** saver.js in a small fake page: time passes with tick(ms), frames are drawn only while the page is visible. */
function page() {
  const timers = new Map();
  const on = {};
  let now = 0;
  let id = 0;
  let frames = [];
  let slides = 0;
  const classes = () => { const set = new Set(); return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c) }; };
  const art = () => ({ classList: classes(), style: { set backgroundImage(_) { slides += 1; } } });
  const arts = [art(), art()];
  const parts = { '.saver-clock': {}, '.saver-copy': { classList: classes() } };
  const saver = { hidden: true, classList: classes(), querySelector: (s) => parts[s], querySelectorAll: () => arts, addEventListener() {} };
  const document = {
    hidden: false, readyState: 'complete', documentElement: { classList: classes() },
    getElementById: (x) => (x === 'saver' ? saver : { hidden: true }), querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (type, fn) => { on[type] = fn; },
  };
  const timer = (every) => (fn, ms) => { id += 1; timers.set(id, { fn, at: now + ms, every: every && ms }); return id; };
  const draw = () => { if (document.hidden) return; const due = frames; frames = []; due.forEach((fn) => fn()); };
  const window = {
    KinoArt: { esc: String, backdrop: () => 'x' }, KinoRights: { feature: () => true, allowed: () => true },
    KinoData: { titles: [{ title: 'A' }, { title: 'B' }] },
  };
  class Clock extends Date { static now() { return now; } }
  vm.runInNewContext(readFileSync(new URL('../web/js/saver.js', import.meta.url), 'utf8'), {
    window, document, tr: (s) => s, localStorage: { getItem: () => null }, Date: Clock,
    addEventListener: (type, fn) => { on[type] = fn; }, requestAnimationFrame: (fn) => frames.push(fn),
    setTimeout: timer(false), setInterval: timer(true), clearInterval: (x) => timers.delete(x), clearTimeout: (x) => timers.delete(x),
  });
  return {
    saver, touch: () => on.pointerdown({ type: 'pointerdown', preventDefault() {}, stopPropagation() {} }),
    see: (visible) => { document.hidden = !visible; on.visibilitychange?.(); draw(); },
    slidesIn(ms) {
      slides = 0;
      for (const end = now + ms; now < end;) {
        now += 100;
        for (const [key, x] of [...timers]) if (timers.has(key) && x.at <= now) { if (x.every) x.at += x.every; else timers.delete(key); x.fn(); }
        draw();
      }
      return slides;
    },
  };
}
const MIN = 60_000;

test('a picture stays nine seconds', () => {
  const p = page();
  p.slidesIn(5 * MIN + 5000);
  assert.equal(p.saver.hidden, false);
  assert.equal(p.slidesIn(90_000), 10);
});

test('a page left in the background for a long time does not speed the pictures up', () => {
  const p = page();
  p.see(false);
  assert.equal(p.slidesIn(20 * MIN), 0, 'nothing passes while nobody can see it');
  p.see(true);
  assert.equal(p.slidesIn(MIN), 0, 'coming back counts as being there');
  p.slidesIn(4 * MIN + 5000);
  assert.equal(p.slidesIn(90_000), 10);
});

test('once woken, nothing goes on behind', () => {
  const p = page();
  p.slidesIn(6 * MIN);
  p.see(false); p.slidesIn(MIN); p.see(true);
  p.touch();
  assert.equal(p.slidesIn(MIN), 0);
  assert.equal(p.saver.hidden, true);
});
