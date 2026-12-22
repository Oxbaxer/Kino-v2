// Kino v2 mockup: what each profile may do, set in Serveur › Personnes and applied everywhere. Shared by every
// profile on this device (localStorage kino2.people), unlike each profile's own data (store.js).
// The owner is always an administrator. Only administrators see « Serveur ».
// API: window.KinoRights = { of(id), mine(), set(id, change), isAdmin(id?), allowed(t), feature(id), defaults }
(function () {
  'use strict';

  const KEY = 'kino2.people';
  const OWNER = 'toi';
  const defaults = {
    toi: { admin: true, ask: true, away: true, kids: false, hour: 'none' },
    sam: { admin: false, ask: true, away: true, kids: false, hour: 'none' },
    alex: { admin: false, ask: true, away: false, kids: false, hour: 'none' },
    enfants: { admin: false, ask: false, away: false, kids: true, hour: '21', lock: true },
  };
  const BASE = { admin: false, ask: true, away: true, kids: false, hour: 'none', lock: false };

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  }

  /** The rights of profile `id`; the owner is always an administrator. */
  function of(id) {
    if(window.KinoLive)return {...BASE,ask:false,away:false,...window.KinoLive.access,id};
    const r = { ...BASE, ...defaults[id], ...load()[id], id };
    return id === OWNER ? { ...r, admin: true, lock: false } : r;
  }
  const mine = () => of(window.KinoStore.profile());
  const isAdmin = (id) => window.KinoLive ? window.KinoLive.admin : of(id ?? window.KinoStore.profile()).admin;

  /** Changes some rights of `id` and returns them. The owner's administrator right cannot be taken away. */
  function set(id, change) {
    if(window.KinoLive)return of(id);
    const all = load();
    const next = { ...all, [id]: { ...all[id], ...change } };
    localStorage.setItem(KEY, JSON.stringify(next));
    dispatchEvent(new CustomEvent('kino:rights', { detail: id }));
    return of(id);
  }

  /** Whether the profile in use may see title `t` (« tout public seulement » keeps only titles marked for all). */
  const allowed = (t) => Boolean(t) && (!mine().kids || t.age === 'tous');

  /** Whether the server's owner left a feature on (Fonctionnalités); always true in the demo. */
  const feature = (id) => !window.KinoLive || window.KinoFeatures.on(id);

  window.KinoRights = { of, mine, set, isAdmin, allowed, feature, defaults };
})();
