// Kino v2 mockup: films kept on this device, to watch without a connection (on a train, a plane). A button on the
// film page opens a sheet with three qualities and their size; the page « Téléchargés » shows the device's space,
// each film's progress, and two plain switches. Per profile (store.js, kino2.offline); downloads are simulated.
// API: window.KinoOffline = { button(t), mountButton(view, t, signal), progressOf(item, now), page(), list() }
(function () {
  'use strict';

  const S = window.KinoStore;
  const { esc, poster } = window.KinoArt;
  const TICK_MS = 500;
  const LEAVE_MS = 320;
  const DEVICE_GB = 64;
  const OTHER_GB = 18.6;   // what the device's other apps take (demo)
  const QUALITIES = [
    { key: 'haute', label: tr('Haute'), note: tr('pour une tablette ou un grand écran'), gbPerHour: 2.4, seconds: 22 },
    { key: 'standard', label: tr('Standard'), note: tr('pour un téléphone'), gbPerHour: 1, seconds: 13 },
    { key: 'eco', label: tr('Économie'), note: tr('prend le moins de place'), gbPerHour: 0.45, seconds: 8 },
  ];
  const ICON = {
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/></svg>',
    done: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19.5h14M7 11.5l3.5 3.5L17 8"/></svg>',
  };

  const quality = (key) => QUALITIES.find((q) => q.key === key) || QUALITIES[1];
  const sizeOf = (t, key) => Math.round((t.mins / 60) * quality(key).gbPerHour * 10) / 10;
  const gb = (n) => tr('{x} Go',{x:n.toFixed(1).replace('.', tr(','))});

  const list = () => S.read('kino2.offline', () => []);
  const save = (items) => S.write('kino2.offline', items);
  const itemOf = (id) => list().find((x) => x.id === id) || null;
  function prefs() {
    try { return { wifi: true, autoDelete: false, ...JSON.parse(localStorage.getItem('kino2.offline.prefs')) }; } catch { return { wifi: true, autoDelete: false }; }
  }
  const savePrefs = (p) => localStorage.setItem('kino2.offline.prefs', JSON.stringify(p));

  /** How far a download is at `now`: { pct 0..1, done, left (seconds) }. Pure. */
  function progressOf(item, now) {
    const total = quality(item.q).seconds * 1000;
    const pct = Math.min(1, Math.max(0, (now - item.at) / total));
    return { pct, done: pct >= 1, left: Math.max(0, Math.ceil((total - (now - item.at)) / 1000)) };
  }

  const usedGb = (items) => items.reduce((s, x) => s + x.size, 0);
  const freeGb = (items) => DEVICE_GB - OTHER_GB - usedGb(items);
  const add = (t, q) => save([{ id: t.id, q, size: sizeOf(t, q), at: Date.now() }, ...list().filter((x) => x.id !== t.id)]);
  const remove = (id) => save(list().filter((x) => x.id !== id));
  const stateText = (p) => (p.done ? tr('Sur l’appareil')+' · '+tr('se regarde sans connexion') : `${tr('Téléchargement')} · ${Math.round(p.pct * 100)} % · ${tr('encore {left} s',{left:p.left})}`);

  // ---------- The button on the film page ----------
  function buttonState(t) {
    const item = itemOf(t.id);
    if (!item) return { html: ICON.down, label: tr('Télécharger pour regarder sans connexion'), state: 'none' };
    const p = progressOf(item, Date.now());
    if (p.done) return { html: ICON.done, label: tr('Téléchargé : voir « Téléchargés »'), state: 'done' };
    return { html: `<span class="offline-ring" style="--p:${p.pct.toFixed(3)}" aria-hidden="true"></span>`, label: tr('Téléchargement {x} %',{x:Math.round(p.pct * 100)}), state: 'busy' };
  }

  function button(t) {
    if (t.kind === 'serie') return '';
    const b = buttonState(t);
    return `<button class="btn btn--icon glass offline-btn" type="button" data-offline data-state="${b.state}" aria-label="${b.label}" title="${b.label}">${b.html}</button>`;
  }

  /** Keeps the film page's button in step with its download; a click asks for a quality, or opens the page. */
  function mountButton(view, t, signal) {
    const b = view.querySelector('[data-offline]');
    if (!b) return;
    const paint = () => {
      const x = buttonState(t);
      if (b.dataset.state === x.state && x.state !== 'busy') return;
      if (b.dataset.state === 'busy' && x.state === 'done' && !window.KinoSpring.reduced()) {
        b.animate([{ transform: 'scale(.7)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'ease-out' });
      }
      b.dataset.state = x.state;
      b.innerHTML = x.html;
      b.setAttribute('aria-label', x.label);
      b.title = x.label;
    };
    const timer = setInterval(paint, TICK_MS);
    signal.addEventListener('abort', () => clearInterval(timer));
    b.addEventListener('click', () => {
      if (b.dataset.state === 'none') openSheet(t, b, paint);
      else location.hash = '#/telecharges';
    }, { signal });
  }

  // ---------- The sheet: which quality ----------
  let dialog = null;
  function openSheet(t, back, onDone) {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'ask offline-sheet glass';
      dialog.setAttribute('aria-labelledby', 'offline-title');
      document.body.append(dialog);
      dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
      dialog.addEventListener('close', () => { if (dialog.back?.isConnected) dialog.back.focus({ preventScroll: true }); });
    }
    dialog.back = back;
    const free = freeGb(list());
    let q = 'standard';
    dialog.innerHTML = `<button class="round glass ask-close" type="button" data-close data-focus aria-label="${tr('Fermer')}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="together-body">
        <p class="eyebrow"><span>${tr('Télécharger')}</span></p>
        <h2 class="together-title" id="offline-title">${esc(t.title)}</h2>
        <p class="together-note">${tr('Pour le regarder sans connexion, dans le train ou l’avion. Il reste {free} sur cet appareil.',{free:gb(free)})}</p>
        <div class="offline-qualities" role="radiogroup" aria-label="${tr('Qualité')}">
          ${QUALITIES.map((x) => {
            const size = sizeOf(t, x.key);
            const fits = size < free;
            return `<button type="button" class="offline-quality" role="radio" data-q="${x.key}" data-focus aria-checked="${x.key === q}" ${fits ? '' : 'disabled'}>
              <span class="offline-q-name">${x.label}</span><span class="offline-q-size">${gb(size)}</span>
              <span class="offline-q-note">${fits ? x.note : tr('pas assez de place')}</span></button>`;
          }).join('')}
        </div>
        <p class="admin-sub">${prefs().wifi ? tr('Il se télécharge seulement en Wi-Fi.') : tr('Il se télécharge aussi avec les données mobiles.')}</p>
        <div class="actions"><button class="btn glass glass--prime" type="button" data-go>${tr('Télécharger')}</button></div>
      </div>`;
    dialog.showModal();
    dialog.querySelector('.offline-qualities').addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]');
      if (!b || b.disabled) return;
      q = b.dataset.q;
      dialog.querySelectorAll('[data-q]').forEach((o) => o.setAttribute('aria-checked', String(o === b)));
    });
    dialog.querySelector('[data-go]').addEventListener('click', () => {
      add(t, q);
      dialog.close();
      onDone?.();
    });
  }

  // ---------- The page « Téléchargés » ----------
  function rowHTML(item, now) {
    const t = window.KinoData.byId(item.id);
    if (!t) return '';
    const p = progressOf(item, now);
    return `<li class="offline-row glass" data-item="${t.id}" data-done="${p.done}">
        <img class="offline-poster" src="${poster(t)}" alt="" width="400" height="600" loading="lazy">
        <div class="offline-body">
          <h3 class="offline-title"><a href="#/titre/${t.id}" data-focus>${esc(t.title)}</a></h3>
          <p class="admin-sub">${quality(item.q).label} · ${gb(item.size)}</p>
          <p class="offline-state" data-state>${stateText(p)}</p>
          <div class="offline-bar" ${p.done ? 'hidden' : ''}><i style="--p:${p.pct.toFixed(3)}"></i></div>
        </div>
        <div class="offline-actions">
          <button class="btn glass glass--prime" type="button" data-play-offline="${t.id}" ${p.done ? '' : 'hidden'}>${tr('Lecture')}</button>
          <button class="round glass" type="button" data-remove="${t.id}" data-focus aria-label="${tr('Supprimer {title} de cet appareil',{title:esc(t.title)})}" title="${tr('Supprimer de cet appareil')}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg></button>
        </div>
      </li>`;
  }

  const spaceText = (items) => `${tr('{items} pour Kino',{items:gb(usedGb(items))})} · ${tr('{items} libres sur {DEVICE_GB} Go',{items:gb(freeGb(items)),DEVICE_GB})}`;
  const sw = (key, on, label) => `<button type="button" class="switch" role="switch" data-pref="${key}" data-focus aria-checked="${on}">
      <span class="switch-track" aria-hidden="true"><i></i></span><span>${label}</span></button>`;

  function page() {
    const items = list().filter((x) => window.KinoData.byId(x.id) && window.KinoRights.allowed(window.KinoData.byId(x.id)));
    const now = Date.now();
    const p = prefs();
    const html = `<header class="page-head">
        <h1 class="page-title">${tr('Téléchargés')}</h1>
        <p class="admin-sub offline-lead">${tr('Les films gardés sur cet appareil, pour les regarder sans connexion.')}</p>
      </header>
      <section class="admin-section">
        <div class="offline-space glass">
          <p class="offline-space-text" data-space>${spaceText(items)}</p>
          <div class="offline-meter" aria-hidden="true"><i class="is-other" style="--w:${(OTHER_GB / DEVICE_GB).toFixed(3)}"></i><i class="is-kino" data-meter style="--w:${(usedGb(items) / DEVICE_GB).toFixed(3)}"></i></div>
          <div class="offline-prefs">${sw('wifi', p.wifi, tr('Télécharger seulement en Wi-Fi'))}${sw('autoDelete', p.autoDelete, tr('Supprimer un film une fois vu'))}</div>
        </div>
        <ul class="offline-list" role="list" data-list ${items.length ? '' : 'hidden'}>${items.map((x) => rowHTML(x, now)).join('')}</ul>
        <div class="offline-empty" data-empty ${items.length ? 'hidden' : ''}><p>${tr('Rien sur cet appareil pour l’instant. Sur la page d’un film, touche la flèche ↓ pour le garder.')}</p><a class="btn glass" href="#/films" data-focus>${tr('Voir les films')}</a></div>
      </section>
      <p class="wishes-demo">${tr('Maquette : rien n’est vraiment téléchargé, les progressions sont simulées.')}</p>`;
    const first = items[0] && window.KinoData.byId(items[0].id);
    return { html, ambient: first || window.KinoData.byId('arrival'), mount };
  }

  function repaintSpace(view) {
    const items = list();
    view.querySelector('[data-space]').textContent = spaceText(items);
    view.querySelector('[data-meter]').style.setProperty('--w', (usedGb(items) / DEVICE_GB).toFixed(3));
  }

  function mount(view, setAmbient, signal) {
    const timer = setInterval(() => {
      const now = Date.now();
      list().forEach((item) => {
        const row = view.querySelector(`[data-item="${CSS.escape(item.id)}"]`);
        if (!row || row.dataset.done === 'true') return;
        const p = progressOf(item, now);
        row.querySelector('.offline-bar i').style.setProperty('--p', p.pct.toFixed(3));
        row.querySelector('[data-state]').textContent = stateText(p);
        if (!p.done) return;
        row.dataset.done = 'true';
        row.querySelector('.offline-bar').hidden = true;
        row.querySelector('[data-play-offline]').hidden = false;
      });
    }, TICK_MS);
    signal.addEventListener('abort', () => clearInterval(timer));

    view.addEventListener('click', (e) => {
      const play = e.target.closest('[data-play-offline]');
      if (play) { window.KinoPlayer.open(play.dataset.playOffline); return; }
      const r = e.target.closest('[data-remove]');
      if (r) {
        const row = r.closest('[data-item]');
        if (row.classList.contains('is-leaving')) return;
        remove(r.dataset.remove);
        const next = row.nextElementSibling || row.previousElementSibling;
        row.classList.add('is-leaving');
        repaintSpace(view);
        setTimeout(() => {
          row.remove();
          if (!view.querySelector('[data-item]')) {
            view.querySelector('[data-list]').hidden = true;
            view.querySelector('[data-empty]').hidden = false;
          }
          next?.querySelector('[data-remove]')?.focus({ preventScroll: true });
        }, LEAVE_MS);
        return;
      }
      const s = e.target.closest('[data-pref]');
      if (s) {
        const on = s.getAttribute('aria-checked') !== 'true';
        savePrefs({ ...prefs(), [s.dataset.pref]: on });
        s.setAttribute('aria-checked', String(on));
      }
    }, { signal });
  }

  window.KinoOffline = { button, mountButton, progressOf, page, list };
})();
