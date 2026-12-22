// Kino v2 mockup: what each profile keeps apart (its list, what it has seen, where it is in a series, its requests,
// its chosen versions), on this device. The owner's profile keeps the plain keys (kino2.list…); another profile adds
// its id (kino2.list.sam). Changing profile fires `kino:profile`, so modules read their data again.
// API: window.KinoStore = { profile(), keyOf(base), read(base, fallback), write(base, value), use(id), OWNER }
(function () {
  'use strict';

  const PROFILE_KEY = 'kino2.profile';
  const OWNER = 'toi';

  const profile = () => window.KinoLive?.uid || localStorage.getItem(PROFILE_KEY) || OWNER;
  const keyOf = (base) => (profile() === OWNER ? base : `${base}.${profile()}`);

  /** The stored value of `base` for the profile in use, or `fallback(profileId)` when there is none (or it is broken). */
  function read(base, fallback) {
    try {
      const raw = localStorage.getItem(keyOf(base));
      if (raw !== null) return JSON.parse(raw);
    } catch { /* a broken value falls back like a missing one */ }
    return fallback(profile());
  }

  const write = (base, value) => localStorage.setItem(keyOf(base), JSON.stringify(value));

  /** Switches profile and lets every module reload its data. */
  function use(id) {
    if (id === profile()) return;
    localStorage.setItem(PROFILE_KEY, id);
    dispatchEvent(new CustomEvent('kino:profile', { detail: id }));
  }

  window.KinoStore = { profile, keyOf, read, write, use, OWNER };
})();
