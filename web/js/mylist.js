// Kino v2 mockup: « Ma liste ». The list itself (kept on this device, in the viewer's order) and its page:
// « Pour ce soir » dims what does not fit the time you have, posters are put in order by dragging them (or with
// « Ranger » and arrows, for touch screens and remotes), and a title removed can be brought back with « Annuler ».
// API: window.KinoMyList = { ids(), has(id), toggle(id), page(), fits(t, limit), reorder(ids, id, to) }
(function () {
  'use strict';

  const KEY = 'kino2.list';
  const UNDO_MS = 5000;
  const DRAG_PX = 6;
  const LIMITS = [['all', tr('Tout'), Infinity], ['105', tr('Moins de 1 h 45'), 105], ['150', tr('Moins de 2 h 30'), 150]];

  // The owner's profile starts with a demo list, the others with an empty one.
  // On a real server the list is its playlist « À voir » (live-list.js); the order stays on this device.
  const shared = () => window.KinoLive?.list;
  const load = () => (shared()?.start(window.KinoStore.read(KEY, () => [])) ?? demo());
  const demo = () => window.KinoStore.read(KEY, (p) => (p === window.KinoStore.OWNER ? ['dune', 'her', 'frieren', 'paris', 'playtime', 'dark'] : []));
  let order = load();
  let saved = order;
  const reload = () => { order = load(); saved = order; };
  addEventListener('kino:profile', reload);
  addEventListener('kino:list', reload);   // the server refused a change
  const save = () => {
    window.KinoStore.write(KEY, order);
    shared()?.sync(saved, order);
    saved = order;
  };
  const ids = () => [...order];
  const has = (id) => order.includes(id);
  function toggle(id) {
    order = has(id) ? order.filter((x) => x !== id) : [...order, id];
    save();
    return has(id);
  }

  /** `ids` with `id` moved to position `to`; pure, so it can be tested. */
  function reorder(list, id, to) {
    const rest = list.filter((x) => x !== id);
    const at = Math.max(0, Math.min(rest.length, to));
    return [...rest.slice(0, at), id, ...rest.slice(at)];
  }

  /** Does a title fit in `limit` minutes? A film by what is left of it, a series by one episode. */
  const leftOf = (t) => Math.round(t.mins * (1 - (t.kind === 'film' ? window.KinoData.progressOf(t) : 0)));
  const fits = (t, limit) => leftOf(t) <= limit;

  const hm = (m) => (m >= 60 ? tr('{x} h {x2}',{x:Math.floor(m / 60),x2:String(m % 60).padStart(2, '0')}) : tr('{m} min',{m}));
  function summary(items) {
    if (!items.length) return '';
    const films = items.filter((t) => t.kind === 'film');
    const n = trn(items.length,'{n} titre','{n} titres');
    return films.length ? `${n} · ${tr('{x} de films à voir',{x:hm(films.reduce((s, t) => s + leftOf(t), 0))})}` : n;
  }

  const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;

  function item(t) {
    const tools = `<button class="round glass mylist-remove" type="button" data-remove="${t.id}" data-focus aria-label="${tr('Retirer {title} de ma liste',{title:window.KinoArt.esc(t.title)})}">${X}</button>
      <span class="mylist-move">
        <button class="round glass" type="button" data-move="-1" data-focus aria-label="${tr('Avancer')}">${ARROW('left')}</button>
        <button class="round glass" type="button" data-move="1" data-focus aria-label="${tr('Reculer')}">${ARROW('right')}</button>
      </span>`;
    return window.KinoViews.card(t)
      .replace('<li class="card">', `<li class="card mylist-item" data-item="${t.id}">`)
      .replace(/<\/li>\s*$/, `${tools}</li>`);
  }

  function page() {
    const items = order.map(window.KinoData.byId).filter(window.KinoRights.allowed);
    const html = `<header class="page-head library-head">
        <div class="library-title">
          <h1 class="page-title">${tr('Ma liste')}</h1>
          <p class="library-count" data-summary>${summary(items)}</p>
          <a class="btn glass library-pick" href="#/journal" data-focus>${tr('Mon journal')}</a>
          <a class="btn glass library-pick" href="#/telecharges" data-focus>${tr('Téléchargés')}</a>
          <button class="btn glass library-pick" type="button" data-arrange aria-pressed="false">${tr('Ranger')}</button>
        </div>
        <div class="library-bar" ${items.length ? '' : 'hidden'}>
          <div class="mylist-tonight"><span class="panel-label" id="tonight">${tr('Pour ce soir')}</span>
            <div class="filters" role="group" aria-labelledby="tonight">${LIMITS.map(([v, l], i) => `<button class="filter" type="button" data-limit="${v}" aria-pressed="${i === 0}">${l}</button>`).join('')}</div>
          </div>
          <p class="mylist-hint"><span class="on-mouse">${tr('Glisse une affiche pour changer l’ordre.')}</span><span class="on-touch">${tr('Touche « Ranger » pour changer l’ordre.')}</span></p>
        </div>
      </header>
      <ul class="grid mylist" role="list">${items.map(item).join('')}</ul>
      <div class="library-empty" data-empty ${items.length ? 'hidden' : ''}><p>${tr('Ta liste est vide. Ajoute un titre depuis sa page avec le bouton +.')}</p>
        <a class="btn glass" href="#/films">${tr('Parcourir les films')}</a></div>`;
    return { html, ambient: items[0] || window.KinoData.byId('mood'), mount };
  }

  // ---------- Behaviour ----------
  function mount(view, setAmbient, signal) {
    const grid = view.querySelector('.mylist');
    let limit = Infinity;
    let undoTimer = 0;
    signal?.addEventListener('abort', () => clearTimeout(undoTimer));
    const byId = window.KinoData.byId;
    const reduced = () => window.KinoSpring.reduced();
    const spring = () => getComputedStyle(document.documentElement).getPropertyValue('--spring-snappy').trim() || 'ease-out';

    const refresh = () => {
      const items = order.map(byId).filter(window.KinoRights.allowed);
      view.querySelector('[data-summary]').textContent = summary(items);
      view.querySelector('[data-empty]').hidden = items.length > 0;
      view.querySelector('.library-bar').hidden = items.length === 0;
      paintFit();
    };
    const paintFit = () => grid.querySelectorAll('.mylist-item').forEach((li) => {
      li.classList.toggle('is-dim', !fits(byId(li.dataset.item), limit));
    });

    /** FLIP: every poster that moved glides from where it was to where it is now. */
    function flip(change, skip) {
      const before = new Map([...grid.children].map((li) => [li, li.getBoundingClientRect()]));
      change();
      if (reduced()) return;
      [...grid.children].forEach((li) => {
        const was = before.get(li);
        if (!was || li === skip) return;
        const now = li.getBoundingClientRect();
        const dx = was.left - now.left, dy = was.top - now.top;
        if (dx || dy) li.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: spring() });
      });
    }

    function place(id, to, skip) {
      order = reorder(order, id, to);
      save();
      flip(() => order.forEach((x) => { const li = grid.querySelector(`[data-item="${x}"]`); if (li) grid.append(li); }), skip);
    }

    // « Pour ce soir »
    view.querySelector('.mylist-tonight').addEventListener('click', (e) => {
      const b = e.target.closest('[data-limit]');
      if (!b) return;
      b.parentElement.querySelectorAll('[data-limit]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      limit = LIMITS.find(([v]) => v === b.dataset.limit)[2];
      paintFit();
      const first = grid.querySelector('.mylist-item:not(.is-dim)');
      if (first) setAmbient(byId(first.dataset.item));
    }, { signal });

    // « Ranger »: arrows on each poster, for touch screens and remotes.
    const arrange = view.querySelector('[data-arrange]');
    arrange.addEventListener('click', () => {
      const on = arrange.getAttribute('aria-pressed') !== 'true';
      arrange.setAttribute('aria-pressed', String(on));
      arrange.textContent = on ? tr('Terminé') : tr('Ranger');
      grid.classList.toggle('is-arranging', on);
    }, { signal });

    grid.addEventListener('click', (e) => {
      const move = e.target.closest('[data-move]');
      if (move) {
        const li = move.closest('.mylist-item');
        place(li.dataset.item, order.indexOf(li.dataset.item) + Number(move.dataset.move));
        // At either end that arrow hides: the focus goes to the other one, never lost.
        const keep = getComputedStyle(move).visibility === 'hidden' ? li.querySelector(`[data-move="${-Number(move.dataset.move)}"]`) : move;
        keep.focus({ preventScroll: true });
        return;
      }
      const remove = e.target.closest('[data-remove]');
      if (remove) removeItem(remove.dataset.remove);
    }, { signal });

    // ---------- Remove, with « Annuler » ----------
    function removeItem(id) {
      const at = order.indexOf(id);
      const li = grid.querySelector(`[data-item="${id}"]`);
      if (!li || li.classList.contains('is-leaving')) return;   // a double click removes once
      li.classList.add('is-leaving');
      const next = li.nextElementSibling || li.previousElementSibling;
      order = order.filter((x) => x !== id);
      save();
      const done = () => { flip(() => li.remove()); refresh(); next?.querySelector('.card-link')?.focus({ preventScroll: true }); };
      if (reduced()) done();
      else li.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.8)' }], { duration: 220, easing: 'ease-in' }).finished.then(done);
      toast(byId(id), () => {
        order = reorder(order, id, at);
        save();
        flip(() => {
          const back = document.createRange().createContextualFragment(item(byId(id))).firstElementChild;
          grid.insertBefore(back, grid.children[at] || null);
          back.animate?.([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: spring() });
        });
        refresh();
        grid.querySelector(`[data-item="${id}"] .card-link`)?.focus({ preventScroll: true });
      });
    }

    function toast(t, undo) {
      view.querySelector('.toast')?.remove();
      clearTimeout(undoTimer);
      view.insertAdjacentHTML('beforeend', `<div class="toast glass" role="status">
          <span>${tr('« {title} » retiré de ta liste.',{title:window.KinoArt.esc(t.title)})}</span>
          <button class="btn glass glass--prime" type="button" data-undo>${tr('Annuler')}</button></div>`);
      const el = view.querySelector('.toast');
      const close = () => {
        const had = el.contains(document.activeElement);
        el.classList.add('is-leaving');
        setTimeout(() => { el.remove(); if (had) grid.querySelector('.card-link')?.focus({ preventScroll: true }); }, 260);
      };
      el.querySelector('[data-undo]').addEventListener('click', () => { clearTimeout(undoTimer); undo(); close(); }, { once: true });
      undoTimer = setTimeout(close, UNDO_MS);
    }

    // ---------- Drag with the mouse to put in order ----------
    let drag = null;
    grid.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button')) return;
      const li = e.target.closest('.mylist-item');
      if (li) drag = { li, x0: e.clientX, y0: e.clientY, moved: false };
    }, { signal });

    addEventListener('pointermove', (e) => {
      if (!drag) return;
      const { li } = drag;
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_PX) return;
        drag.moved = true;
        const r = li.getBoundingClientRect();
        drag.grab = { x: e.clientX - r.left, y: e.clientY - r.top };
        li.classList.add('is-lifted');
        grid.classList.add('is-sorting');
      }
      // Where the poster would sit: over another poster, take its place.
      const over = [...grid.children].find((o) => {
        if (o === li) return false;
        const r = o.getBoundingClientRect();
        return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
      });
      // A poster that just made room glides away under the hand: it is not taken again until the hand leaves it.
      if (over && over !== drag.last) place(li.dataset.item, [...grid.children].indexOf(over), li);
      drag.last = over;
      // The lifted poster follows the hand from wherever its place now is.
      li.style.transform = 'none';
      const home = li.getBoundingClientRect();
      li.style.transform = `translate(${e.clientX - drag.grab.x - home.left}px, ${e.clientY - drag.grab.y - home.top}px) scale(1.06)`;
    }, { signal });

    // A cancelled pointer (the browser took the gesture) ends the drag like a release.
    addEventListener('pointercancel', () => drop(), { signal });
    addEventListener('pointerup', () => drop(), { signal });
    function drop() {
      if (!drag) return;
      const { li, moved } = drag;
      drag = null;
      if (!moved) return;
      grid.classList.remove('is-sorting');
      const from = li.style.transform;
      li.style.transform = '';
      li.classList.remove('is-lifted');
      if (!reduced()) li.animate([{ transform: from }, { transform: 'none' }], { duration: 480, easing: spring() });
      // The click that ends a drag must not open the title.
      const swallow = (e) => { e.preventDefault(); e.stopPropagation(); };
      grid.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => grid.removeEventListener('click', swallow, { capture: true }), 0);   // released elsewhere: no click comes
    }
    grid.addEventListener('dragstart', (e) => e.preventDefault(), { signal });

    paintFit();
  }

  window.KinoMyList = { ids, has, toggle, page, fits, reorder };
})();
