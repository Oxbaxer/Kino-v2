// Kino v2 mockup: a household code to leave a locked profile (Enfants by default), so a child cannot switch to an
// adult's profile. A big pad (touch, mouse, digits on the keyboard, a remote's arrows) asks for 4 digits; after
// 5 wrong tries it waits 30 seconds. The owner sets the code in Serveur › Personnes. Kept on this device
// (localStorage kino2.lock: { code, fails, until }); the mockup's code starts at 1234.
// API: window.KinoLock = { ask(back) → Promise<boolean>, setCode(code), validCode(code), check(input, state, now) }
(function () {
  'use strict';

  const KEY = 'kino2.lock';
  const LENGTH = 4;
  const MAX_FAILS = 5;
  const WAIT_MS = 30000;
  const DEFAULT_CODE = '1234';

  function load() {
    try { return { code: DEFAULT_CODE, fails: 0, until: 0, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { code: DEFAULT_CODE, fails: 0, until: 0 }; }
  }
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));

  /** Four digits, nothing else. Pure. */
  const validCode = (c) => /^\d{4}$/.test(c);

  /** What a try gives: { ok, state, waitS }. Pure. */
  function check(input, s, now) {
    if (s.until > now) return { ok: false, state: s, waitS: Math.ceil((s.until - now) / 1000) };
    if (input === s.code) return { ok: true, state: { ...s, fails: 0, until: 0 }, waitS: 0 };
    const fails = s.fails + 1;
    const until = fails >= MAX_FAILS ? now + WAIT_MS : 0;
    return { ok: false, state: { ...s, fails: until ? 0 : fails, until }, waitS: until ? WAIT_MS / 1000 : 0 };
  }

  function setCode(code) {
    if (!validCode(code)) return false;
    save({ ...load(), code, fails: 0, until: 0 });
    return true;
  }

  // ---------- The pad ----------
  const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];

  function ask(back) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'ask lock glass';
      d.setAttribute('aria-labelledby', 'lock-title');
      d.innerHTML = `<button class="round glass ask-close" type="button" data-close data-focus aria-label="${tr('Annuler')}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        <div class="together-body lock-body">
          <svg class="lock-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>
          <h2 class="together-title" id="lock-title">${tr('Code de la maison')}</h2>
          <p class="together-note">${tr('Pour quitter ce profil, demande le code à un adulte.')}</p>
          <div class="lock-dots" aria-hidden="true">${'<i></i>'.repeat(LENGTH)}</div>
          <p class="lock-msg" role="status" aria-live="polite"></p>
          <div class="lock-pad">${KEYS.map((k) => (k === 'del'
            ? '<button type="button" class="lock-key is-soft" data-key="del" data-focus aria-label="'+tr('Effacer')+'">⌫</button>'
            : k === 'ok' ? '<button type="button" class="lock-key is-soft" data-key="ok" data-focus aria-label="'+tr('Valider')+'">OK</button>'
              : `<button type="button" class="lock-key" data-key="${k}" data-focus>${k}</button>`)).join('')}</div>
        </div>`;
      document.body.append(d);
      let input = '';
      let ticker = 0;
      const dots = d.querySelectorAll('.lock-dots i');
      const msg = d.querySelector('.lock-msg');
      const paint = () => dots.forEach((dot, i) => dot.classList.toggle('is-on', i < input.length));

      const waiting = () => {
        clearInterval(ticker);
        const left = () => Math.ceil((load().until - Date.now()) / 1000);
        const show = () => {
          const s = left();
          d.querySelector('.lock-pad').inert = s > 0;
          msg.textContent = s > 0 ? tr('Trop d’essais. Réessaie dans {s} s.',{s}) : '';
          if (s <= 0) { clearInterval(ticker); d.querySelector('[data-key="1"]').focus(); }
        };
        show();
        ticker = setInterval(show, 1000);
      };

      const submit = () => {
        const r = check(input, load(), Date.now());
        save(r.state);
        input = '';
        paint();
        if (r.ok) { finish(true); return; }
        if (!window.KinoSpring.reduced()) d.querySelector('.lock-dots').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-12px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }], { duration: 380 });
        if (r.waitS) waiting();
        else msg.textContent = tr('Ce n’est pas le bon code.');
      };

      const press = (k) => {
        if (d.querySelector('.lock-pad').inert) return;
        if (k === 'del') input = input.slice(0, -1);
        else if (k === 'ok') { if (input.length === LENGTH) submit(); return; }
        else if (input.length < LENGTH) { input += k; msg.textContent = ''; }
        paint();
        if (input.length === LENGTH) setTimeout(submit, 140);   // a short beat to see the fourth dot
      };

      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearInterval(ticker);
        d.close();
        d.remove();
        if (!ok && back?.isConnected) back.focus({ preventScroll: true });
        resolve(ok);
      };

      d.addEventListener('click', (e) => {
        if (e.target === d || e.target.closest('[data-close]')) { finish(false); return; }
        const k = e.target.closest('[data-key]');
        if (k) press(k.dataset.key);
      });
      d.addEventListener('keydown', (e) => {
        if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
      });
      d.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
      d.showModal();
      if (load().until > Date.now()) waiting(); else d.querySelector('[data-key="1"]').focus();
    });
  }

  window.KinoLock = { ask, setCode, validCode, check };
})();
