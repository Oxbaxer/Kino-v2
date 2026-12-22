// The rows of the home page, in the order each profile likes, without those it does not want (« Mes préférences »).
// Kept per profile (store.js, kino2.home: { order: [id], hidden: [id] }).
// API: window.KinoHomeOrder = { arrange(rows, choice), shift(ids, id, by), apply(rows), card(), mount(view, signal) }
(function () {
  'use strict';

  /** The rows in the chosen order, each marked hidden or not. A row the choice does not know follows its usual neighbour. */
  function arrange(rows, choice) {
    const known = new Set(rows.map((r) => r.id));
    const order = (choice?.order || []).filter((id, i, all) => known.has(id) && all.indexOf(id) === i);
    rows.forEach((r, i) => {
      if (order.includes(r.id)) return;
      const before = i ? order.indexOf(rows[i - 1].id) : -1;
      order.splice(before + 1, 0, r.id);
    });
    const hidden = new Set(choice?.hidden || []);
    return order.map((id) => ({ ...rows.find((r) => r.id === id), hidden: hidden.has(id) }));
  }

  function shift(ids, id, by) {
    const from = ids.indexOf(id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= ids.length) return ids;
    const out = ids.filter((x) => x !== id);
    out.splice(to, 0, id);
    return out;
  }

  if (typeof window === 'undefined') { module.exports = { arrange, shift }; return; }

  const KEY = 'kino2.home';
  const { esc } = window.KinoArt;
  const read = () => window.KinoStore.read(KEY, () => ({}));
  const apply = (rows) => arrange(rows, read());
  const ARROW = { '-1': 'M6 15l6-6 6 6', 1: 'M6 9l6 6 6-6' };
  const arrow = (r, by, off) => `<button class="round glass" type="button" data-row-move="${by}" data-focus ${off ? 'disabled' : ''} aria-label="${by < 0 ? tr('Monter « {title} »', { title: esc(r.title) }) : tr('Descendre « {title} »', { title: esc(r.title) })}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ARROW[by]}"/></svg></button>`;

  const list = () => {
    const rows = apply(window.KinoHome.sections());
    return rows.map((r, i) => `<li data-row="${esc(r.id)}" class="${r.hidden ? 'is-off' : ''}">
        <button type="button" class="switch" role="switch" data-row-show data-focus aria-checked="${!r.hidden}"><span class="switch-track" aria-hidden="true"><i></i></span><span>${esc(r.title)}</span></button>
        ${arrow(r, -1, i === 0)}${arrow(r, 1, i === rows.length - 1)}</li>`).join('');
  };

  const card = () => `<section class="admin-card glass prefs-card home-order" aria-labelledby="pr-home">
      <h2 id="pr-home">${tr('Mon accueil')}</h2>
      <p class="admin-sub setting-note">${tr('Choisis les rangées que tu veux voir, et leur ordre.')}</p>
      <ol class="home-rows">${list()}</ol>
      <button class="btn glass" type="button" data-home-reset data-focus>${tr('Remettre comme au début')}</button>
    </section>`;

  function mount(view, signal, saved) {
    const root = view.querySelector('.home-order');
    const ol = root.querySelector('ol');
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-home-reset]')) {
        window.KinoStore.write(KEY, {});
        ol.innerHTML = list();
        saved();
        return;
      }
      const id = e.target.closest('[data-row]')?.dataset.row;
      const move = e.target.closest('[data-row-move]');
      const show = e.target.closest('[data-row-show]');
      if (!id || !(move || show)) return;
      const rows = apply(window.KinoHome.sections());
      const hidden = rows.filter((r) => (r.id === id && show ? !r.hidden : r.hidden)).map((r) => r.id);
      const ids = rows.map((r) => r.id);
      // Rows with nothing in them today are not listed: what was chosen for them is kept.
      const old = read();
      const away = (x) => !ids.includes(x);
      const order = move ? shift(ids, id, Number(move.dataset.rowMove)) : ids;
      window.KinoStore.write(KEY, { order: [...order, ...(old.order || []).filter(away)], hidden: [...hidden, ...(old.hidden || []).filter(away)] });
      const tops = new Map([...ol.children].map((li) => [li.dataset.row, li.getBoundingClientRect().top]));
      ol.innerHTML = list();
      if (!window.KinoSpring.reduced()) {
        for (const li of ol.children) {
          const dy = tops.get(li.dataset.row) - li.getBoundingClientRect().top;
          if (dy) li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
        }
      }
      const li = ol.querySelector(`[data-row="${CSS.escape(id)}"]`);
      const same = move && li.querySelector(`[data-row-move="${move.dataset.rowMove}"]:not(:disabled)`);
      (same || (move && li.querySelector('[data-row-move]:not(:disabled)')) || li.querySelector('[data-row-show]')).focus({ preventScroll: true });
      saved();
    }, { signal });
  }

  window.KinoHomeOrder = { arrange, shift, apply, card, mount };
})();
