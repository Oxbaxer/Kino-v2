// Kino v2 mockup: what happened since the last visit. A bell in the dock with the count of unread notices opens a
// glass panel: a request that arrived or was refused (from catalogue.js, live), a new episode, an invitation to
// watch together (demo, owner only). Touching one goes to it and marks it read; « Tout marquer comme lu ».
// Read notices are kept per profile (store.js, kino2.notices.read).
// API: window.KinoNotices = { list(now), unread(list, read), paint(), toggle(force) }
(function () {
  'use strict';

  const S = window.KinoStore;
  const { esc, poster } = window.KinoArt;
  const TICK_MS = 2000;
  const MIN = 60000;

  // The owner's demo notices: [id, minutes ago, title id, text, link].
  const SEED = [
    ['n-bear', 40, 'bear', tr('Nouvel épisode : The Bear, saison 2 épisode 5'), '#/titre/bear'],
    ['n-together', 95, 'parasite', tr('Sam t’invite à regarder Parasite ce soir'), '#/titre/parasite'],
    ['n-frieren', 60 * 26, 'frieren', tr('Frieren : la saison 1 est complète'), '#/titre/frieren'],
  ];

  const readSet = () => new Set(S.read('kino2.notices.read', () => []));
  const saveRead = (set) => S.write('kino2.notices.read', [...set]);

  /** Every notice for the profile in use, newest first. */
  function list(now) {
    if (window.KinoLive) return window.KinoLive.notices?.list() || [];   // live-wishes.js
    const items = [];
    if (S.profile() === S.OWNER) {
      SEED.forEach(([id, ago, tid, text, href]) => {
        const t = window.KinoData.byId(tid);
        if (t && window.KinoRights.allowed(t)) items.push({ id, at: now - ago * MIN, art: t, text, href });
      });
    }
    window.KinoCatalogue.requests().forEach((r) => {
      const t = window.KinoCatalogue.byId(r.id);
      if (!t) return;
      const s = window.KinoCatalogue.stateOf(r, now).state;
      if (s === 'available') items.push({ id: `req-${r.id}-available`, at: r.fixed ? r.at : now, art: t, text: tr('« {title} » est arrivé : ta demande est prête',{title:t.title}), href: '#/souhaits/demandes' });
      if (s === 'refused') items.push({ id: `req-${r.id}-refused`, at: r.at, art: t, text: tr('« {title} » : demande refusée. {reason}', { title: t.title, reason: r.reason || '' }).trim(), href: '#/souhaits/demandes' });
    });
    return items.sort((a, b) => b.at - a.at);
  }

  /** How many notices are not read yet. Pure. */
  const unread = (items, read) => items.filter((n) => !n.seen && !read.has(n.id)).length;

  function ago(at, now) {
    const m = Math.round((now - at) / MIN);
    if (m < 1) return tr('à l’instant');
    if (m < 60) return tr('il y a {m} min',{m});
    const h = Math.round(m / 60);
    if (h < 24) return tr('il y a {h} h',{h});
    const d = Math.round(h / 24);
    return d === 1 ? tr('hier') : tr('il y a {d} jours',{d});
  }

  // ---------- Dock button and panel ----------
  const bell = () => document.querySelector('.dock [data-action="notices"]');
  const panel = () => document.getElementById('notices');
  let lastCount = -1;
  let lastKey = '';   // the panel is drawn again only when what it shows changes

  function paintBadge(items, read) {
    const b = bell();
    const n = unread(items, read);
    const badge = b.querySelector('.notice-count');
    badge.textContent = n > 9 ? '9+' : String(n);
    badge.hidden = !n;
    b.setAttribute('aria-label', n ? trn(n,'Notifications : {n} non lue','Notifications : {n} non lues') : 'Notifications');
    if (lastCount >= 0 && n > lastCount && !window.KinoSpring.reduced()) {
      b.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(14deg)' }, { transform: 'rotate(-12deg)' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(0)' }], { duration: 700, easing: 'ease-out' });
    }
    lastCount = n;
  }

  function rowHTML(n, read, now) {
    const isNew = !n.seen && !read.has(n.id);
    return `<li><a class="notice${isNew ? ' is-new' : ''}" href="${n.href}" data-notice="${esc(n.id)}" data-focus>
        <img class="notice-art" src="${poster(n.art)}" alt="" width="400" height="600">
        <span class="notice-text">${esc(n.text)}<span class="notice-time">${ago(n.at, now)}${isNew ? ' · '+tr('nouveau') : ''}</span></span>
        ${isNew ? '<span class="notice-dot" aria-hidden="true"></span>' : ''}
      </a></li>`;
  }

  function paintPanel(items, read, now) {
    const p = panel();
    const n = unread(items, read);
    const had = document.activeElement?.closest?.('#notices') ? document.activeElement.dataset.notice : null;
    p.innerHTML = `<div class="notices-head"><p class="ambiance-title">Notifications</p>
        ${n ? '<button class="link-btn" type="button" data-read-all data-focus>'+tr('Tout marquer comme lu')+'</button>' : ''}</div>
      ${items.length ? `<ul class="notices-list" role="list">${items.map((x) => rowHTML(x, read, now)).join('')}</ul>`
        : '<p class="notices-empty">'+tr('Rien de nouveau. Quand une demande arrive ou qu’un épisode s’ajoute, tu le verras ici.')+'</p>'}`;
    if (had) p.querySelector(`[data-notice="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
  }

  function paint() {
    const now = Date.now();
    const items = list(now);
    const read = readSet();
    paintBadge(items, read);
    const key = items.map((n) => `${n.id}:${n.seen || read.has(n.id)}:${ago(n.at, now)}`).join('|');
    if (!panel().hidden && key !== lastKey) paintPanel(items, read, now);
    lastKey = panel().hidden ? '' : key;
  }

  function toggle(force) {
    const p = panel();
    const open = force ?? p.hidden;
    p.hidden = !open;
    bell().setAttribute('aria-expanded', String(open));
    if (open) {
      paint();
      (p.querySelector('.notice.is-new') || p.querySelector('[data-focus]'))?.focus({ preventScroll: true });
    }
  }

  function init() {
    const p = panel();
    if (!p || !bell()) return;
    bell().addEventListener('click', () => toggle());
    p.addEventListener('click', (e) => {
      if (e.target.closest('[data-read-all]')) {
        saveRead(new Set([...readSet(), ...list(Date.now()).map((n) => n.id)]));
        window.KinoLive?.notices.seen();
        paint();
        p.querySelector('.notice')?.focus({ preventScroll: true });
        return;
      }
      const a = e.target.closest('[data-notice]');
      if (a) {
        saveRead(new Set([...readSet(), a.dataset.notice]));
        toggle(false);
        paint();
      }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !p.hidden) { toggle(false); bell().focus(); } });
    document.addEventListener('pointerdown', (e) => { if (!p.hidden && !p.contains(e.target) && !bell().contains(e.target)) toggle(false); });
    addEventListener('kino:profile', () => { lastCount = -1; paint(); });
    addEventListener('kino:rights', paint);
    setInterval(paint, TICK_MS);
    paint();
  }

  window.KinoNotices = { list, unread, paint, toggle };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
