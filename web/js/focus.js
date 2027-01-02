// Kino v2 mockup: remote-control navigation. Arrow keys move to the nearest focusable element in that
// direction (TV remotes, keyboards); Enter activates; Back/Escape goes back.
// API: window.KinoFocus = { move(direction), first(root) }
(function () {
  'use strict';

  const SELECTOR = '[data-focus], .card-link, .filter, .btn';
  const visible = (el) => {
    if (el.matches(':disabled') || getComputedStyle(el).visibility === 'hidden' || el.closest('[hidden], [inert]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  function candidates() {
    const dialog = document.querySelector('dialog[open], .sheet:not([hidden]), .ambiance:not([hidden]), .player:not([hidden], .is-corner)');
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
    let next;
    const tvForm = document.documentElement.dataset.screen === 'tv' && current?.closest('.studio,.admin-tabs,.studio-open');
    if(tvForm && dy){
      const controls=list.filter(el=>el.closest('.studio,.admin-tabs,.studio-open'));
      if(current.closest('.admin-tabs') && dy>0)next=controls.find(el=>el.matches('.studio-open'));
      else next=controls[controls.indexOf(current)+dy];
    }
    // A line of the downloads: up and down stay in the same column, left and right go along the line.
    const row = current?.closest('.dl-row');
    if (row && dx) {
      const along = [...row.querySelectorAll('[data-col]')];
      next = along[along.indexOf(current) + dx];
      if (!next) return true;
    } else if (row) {
      const other = dy > 0 ? row.nextElementSibling : row.previousElementSibling;
      const after = (el) => row.compareDocumentPosition(el) & (dy > 0 ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING);
      next = other ? other.querySelector(`[data-col="${current.dataset.col || 'name'}"]`) || other.querySelector('[data-col="name"]')
        : list.filter((el) => after(el) && el.closest('.studio')).at(dy > 0 ? 0 : -1);
    }
    // An episode: left and right follow the strip, up reaches its « vu » check, then the seasons above.
    const ep = current?.closest('.ep');
    if (ep) {
      const kind = current.matches('.ep-seen') ? '.ep-seen' : '.ep-link';
      if (dx) {
        next = (dx > 0 ? ep.nextElementSibling : ep.previousElementSibling)?.querySelector(kind);
        if (!next) return true;
      } else if (kind === '.ep-link' && dy < 0) next = ep.querySelector('.ep-seen');
      else if (kind === '.ep-seen') next = dy > 0 ? ep.querySelector('.ep-link') : list.find((el) => el.matches('.seasons [aria-pressed="true"]')) || list.find((el) => el.closest('.ep-actions'));
    }
    const grid = current?.closest('.grid');
    if (grid && current.matches('.card-link') && grid.previousElementSibling?.matches('.library-head') && !grid.classList.contains('mylist')) {
      const cards = list.filter(el => el.matches('.card-link') && grid.contains(el));
      const index = window.KinoGridStep(cards.map(el => el.parentElement.offsetTop), cards.indexOf(current), dir);
      if (index !== null) next = cards[index];
      if (next === current) return true;
    }
    next ??= current ? nearest(current, dx, dy, list) : list[0];
    if (!next) return false;
    if (!ep && next.matches('.ep-seen')) next = next.closest('.ep').querySelector('.ep-link');
    next.focus({ preventScroll: true });
    // On a TV the element in focus stays near the middle of its row, so what comes next is always in view.
    const tv = document.documentElement.dataset.screen === 'tv';
    next.scrollIntoView({ block: 'nearest', inline: tv && next.closest('.track') ? 'center' : 'nearest', behavior: window.KinoSpring.reduced() ? 'auto' : 'smooth' });
    if (dy && next.closest('.shelf')) next.closest('.shelf').scrollIntoView({ block: 'center', behavior: window.KinoSpring.reduced() ? 'auto' : 'smooth' });
    return true;
  }

  /** Focuses the first control of `root`; returns it (or null). */
  function first(root) {
    const preferred = root.querySelector('.detail [data-play], .disc-order [aria-current], .explore-modes [aria-current], .cycle-films .card-link');
    const el = preferred || [...root.querySelectorAll(SELECTOR)].find(visible) || null;
    el?.focus({ preventScroll: true, focusVisible: true });
    return el;
  }

  document.addEventListener('keydown', (e) => {
    if(e.defaultPrevented || e.altKey || e.ctrlKey)return;
    const remote=document.documentElement.dataset.screen==='tv' && e.target.closest('.studio,.account-form,.screening');
    if(remote && e.key==='Enter' && e.target.matches('select') && e.target.showPicker){
      try{e.target.showPicker();e.preventDefault();}catch{} // Native fallback.
      return;
    }
    if(remote && e.key==='Enter' && e.target.matches('input[type=checkbox]')){
      e.preventDefault();e.target.click();return;
    }
    if(e.target.matches('input, textarea, select')){
      if(!remote || e.target.matches('textarea'))return;
      if(!['ArrowUp','ArrowDown'].includes(e.key)){
        if(e.target.matches('select') && e.key.startsWith('Arrow'))e.preventDefault();
        return;
      }
      e.preventDefault();
    }
    const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
    if (dir) document.documentElement.classList.add('remote-used');
    if (dir && !e.altKey && !e.ctrlKey && move(dir)) e.preventDefault();
  });

  window.KinoFocus = { move, first };
})();
