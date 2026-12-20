// Kino v2 mockup: remote-control navigation. Arrow keys move to the nearest focusable element in that
// direction (TV remotes, keyboards); Enter activates; Back/Escape goes back.
// API: window.KinoFocus = { move(direction), first(root) }
(function () {
  'use strict';

  const SELECTOR = '[data-focus], .card-link, .filter, .btn';
  const visible = (el) => {
    if (el.closest('[hidden], [inert]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  function candidates() {
    const dialog = document.querySelector('dialog[open], .sheet:not([hidden]), .ambiance:not([hidden]), .player:not([hidden])');
    const scope = dialog || document;
    return [...scope.querySelectorAll(SELECTOR)].filter(visible);
  }

  /** The best element from `from` in direction dx/dy: close along the axis, aligned across it. */
  function nearest(from, dx, dy, list) {
    const a = from.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, score = Infinity;
    for (const el of list) {
      if (el === from) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const along = (bx - ax) * dx + (by - ay) * dy;
      if (along <= 4) continue;
      const across = Math.abs((bx - ax) * dy + (by - ay) * dx);
      const s = along + across * 2.2;
      if (s < score) { score = s; best = el; }
    }
    return best;
  }

  function move(dir) {
    const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir];
    const list = candidates();
    const current = list.includes(document.activeElement) ? document.activeElement : null;
    const next = current ? nearest(current, dx, dy, list) : list[0];
    if (!next) return false;
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: window.KinoSpring.reduced() ? 'auto' : 'smooth' });
    if (dy && next.closest('.shelf')) next.closest('.shelf').scrollIntoView({ block: 'center', behavior: 'smooth' });
    return true;
  }

  const first = (root) => root.querySelector(SELECTOR)?.focus({ preventScroll: true });

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea')) return;
    const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
    if (dir && !e.altKey && !e.ctrlKey && move(dir)) e.preventDefault();
  });

  window.KinoFocus = { move, first };
})();
