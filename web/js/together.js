// Kino v2 mockup: « Regarder ensemble ». From a title page, invite people of the household; each one says when
// they are ready (simulated), then one button starts the film for everybody. In the player: who is watching, a
// pause or a jump made by one is made for all, and quick reactions that float up the screen.
// API: window.KinoTogether = { button(t), open(t, back), playerHTML(ids), layersHTML(), mount(root, ids), stop() }
(function () {
  'use strict';

  const { esc } = window.KinoArt;
  const READY_MS = [1300, 2300, 3100];   // when each invited person says they are ready (demo)
  const FRIEND_REACT_MS = 13000;          // how often someone else reacts in the player (demo)
  const REACTIONS = [['❤️', tr('J’adore')], ['😂', tr('Drôle')], ['😮', tr('Waouh')], ['😢', tr('Émouvant')]];
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.5" cy="9.5" r="2.6"/><path d="M15.5 14.2c2.6-.3 4.6 1.3 5 4.3"/></svg>';

  const face = (p) => `background:linear-gradient(135deg,#fff,${p.colour})`;
  const people = () => window.KinoProfiles.all;
  const who = (id) => people().find((p) => p.id === id);
  /** Whether profile `id` may see `t` (its « tout public seulement » right). */
  const mayWatch = (id, t) => !window.KinoRights.of(id).kids || t.age === 'tous';

  const button = (t) => `<button class="btn btn--icon glass" type="button" data-together="${t.id}" aria-label="${tr('Regarder ensemble')}" title="${tr('Regarder ensemble')}">${ICON}</button>`;

  let dialog = null;
  let timers = [];
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  function sheetHTML(t) {
    const me = window.KinoStore.profile();
    const others = people().filter((p) => p.id !== me);
    return `<button class="round glass ask-close" type="button" data-close data-focus aria-label="${tr('Fermer')}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="together-body">
        <p class="eyebrow"><span>${tr('Regarder ensemble')}</span></p>
        <h2 class="together-title" id="together-title">${esc(t.title)}</h2>
        <p class="together-note">${tr('Choisis qui regarde avec toi. Chacun le voit sur son écran, au même moment : une pause ou un saut se fait pour tout le monde.')}</p>
        <ul class="together-people" role="list">
          ${others.map((p) => {
            const ok = mayWatch(p.id, t);
            return `<li><button type="button" class="together-person" data-person="${p.id}" data-focus aria-pressed="false" ${ok ? '' : 'disabled'}>
              <span class="profile-face" style="${face(p)}">${esc(p.letter)}</span>
              <span class="together-name">${esc(p.name)}</span>
              <span class="together-state" data-state>${ok ? tr('Inviter') : tr('Pas pour ce profil')}</span></button></li>`;
          }).join('')}
        </ul>
        <div class="actions">
          <button class="btn glass" type="button" data-invite disabled>${tr('Inviter')}</button>
          <button class="btn glass glass--prime" type="button" data-start disabled>${tr('Lancer pour tout le monde')}</button>
        </div>
      </div>`;
  }

  function open(t, back) {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'ask together glass';
      dialog.setAttribute('aria-labelledby', 'together-title');
      document.body.append(dialog);
      dialog.addEventListener('close', () => { clearTimers(); dialog.back?.isConnected && dialog.back.focus({ preventScroll: true }); });
      dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
    }
    clearTimers();
    dialog.back = back;
    dialog.innerHTML = sheetHTML(t);
    dialog.showModal();
    const picked = new Set();
    const ready = new Set();
    const invite = dialog.querySelector('[data-invite]');
    const startBtn = dialog.querySelector('[data-start]');
    let sent = false;

    dialog.querySelector('.together-people').addEventListener('click', (e) => {
      const b = e.target.closest('[data-person]');
      if (!b || sent) return;
      const id = b.dataset.person;
      picked.has(id) ? picked.delete(id) : picked.add(id);
      b.setAttribute('aria-pressed', String(picked.has(id)));
      b.querySelector('[data-state]').textContent = picked.has(id) ? tr('Choisi') : tr('Inviter');
      invite.disabled = !picked.size;
      invite.textContent = picked.size > 1 ? tr('Inviter {size} personnes',{size:picked.size}) : tr('Inviter');
    });

    invite.addEventListener('click', () => {
      sent = true;
      invite.disabled = true;
      invite.textContent = tr('Invitation envoyée');
      dialog.querySelectorAll('[data-person]').forEach((b) => {
        if (!picked.has(b.dataset.person)) { b.disabled = true; return; }
        b.classList.add('is-waiting');
        b.querySelector('[data-state]').textContent = tr('En attente…');
      });
      [...picked].forEach((id, i) => timers.push(setTimeout(() => {
        ready.add(id);
        const b = dialog.querySelector(`[data-person="${id}"]`);
        b.classList.replace('is-waiting', 'is-ready');
        b.querySelector('[data-state]').textContent = tr('Prêt ✓');
        startBtn.disabled = false;
        startBtn.textContent = ready.size === picked.size ? tr('Lancer pour tout le monde') : trn(ready.size,'Lancer avec {n} personne','Lancer avec {n} personnes');
      }, READY_MS[i] ?? READY_MS.at(-1) + i * 600)));
    });

    startBtn.addEventListener('click', () => {
      const ids = [...ready];
      dialog.close();
      dialog.back?.focus({ preventScroll: true });   // the player gives focus back to it when it closes
      window.KinoPlayer.open(t.id, { together: ids });
    });
  }

  // ---------- In the player ----------
  function playerHTML(ids) {
    const me = window.KinoProfiles.current();
    const faces = [me, ...ids.map(who).filter(Boolean)];
    return `<div class="together-bar glass" role="group" aria-label="${tr('Regarder ensemble')}">
        <span class="together-faces">${faces.map((p) => `<span class="profile-face" style="${face(p)}" title="${esc(p.name)}">${esc(p.letter)}</span>`).join('')}</span>
        <span class="together-label">${tr('Ensemble')}</span>
        <span class="together-reacts">${REACTIONS.map(([e, l]) => `<button type="button" data-react="${e}" data-focus aria-label="${tr('Réagir : {l}',{l})}">${e}</button>`).join('')}</span>
      </div>`;
  }

  /** Layers over the picture: reactions floating up, and what was done for everybody. */
  const layersHTML = () => '<div class="together-float" aria-hidden="true"></div><p class="together-notice" role="status"></p>';

  let friendTimer = 0;
  function float(root, emoji, p) {
    const layer = root.querySelector('.together-float');
    if (!layer) return;
    const el = document.createElement('span');
    el.className = 'together-reaction';
    el.style.setProperty('--x', `${Math.round(Math.random() * 60 - 30)}px`);
    el.innerHTML = `${emoji}<span class="profile-face" style="${face(p)}">${esc(p.letter)}</span>`;
    layer.append(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    if (window.KinoSpring.reduced()) setTimeout(() => el.remove(), 1600);
  }

  function notice(root, text) {
    const n = root.querySelector('.together-notice');
    if (!n) return;
    n.textContent = text;
    n.classList.remove('is-on'); void n.offsetWidth; n.classList.add('is-on');
  }

  /** Wires the bar of a player opened together; `say(text)` is called by the player on a pause, a play or a jump. */
  function mount(root, ids) {
    stop();
    root.querySelector('.together-reacts')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-react]');
      if (b) float(root, b.dataset.react, window.KinoProfiles.current());
    });
    const friends = ids.map(who).filter(Boolean);
    friendTimer = setInterval(() => {
      if (!root.isConnected || root.classList.contains('is-paused')) return;
      const p = friends[Math.floor(Math.random() * friends.length)];
      float(root, REACTIONS[Math.floor(Math.random() * REACTIONS.length)][0], p);
    }, FRIEND_REACT_MS);
    return (text) => notice(root, text);
  }

  const stop = () => clearInterval(friendTimer);

  window.KinoTogether = { button, open, playerHTML, layersHTML, mount, stop };
})();
