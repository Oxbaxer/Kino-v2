// Kino v2 mockup: « Diffuser sur un écran » from the player. A button lists the house's screens (found after a short
// search; simulated); choosing one sends the film there and this device becomes the remote: the picture dims under
// a card « Sur Télé du salon », pause, ±10 s and the bar still work, subtitles show on the other screen.
// « Cet appareil » brings it back. Nothing is kept once the player closes.
// API: window.KinoCast = { buttonHTML(), layersHTML(), toggle(root), choose(root, id), active(), stop() }
(function () {
  'use strict';

  const { esc } = window.KinoArt;
  const SEARCH_MS = 900;
  const NOTICE_MS = 2200;
  const DEVICES = [
    { id: 'salon', name: tr('Télé du salon'), kind: 'Kino', note: tr('Meilleure image, son Dolby Atmos') },
    { id: 'chambre', name: tr('Chromecast de la chambre'), kind: 'Chromecast', note: tr('Image adaptée à l’écran') },
  ];
  const HERE = { id: 'here', name: tr('Cet appareil'), note: tr('Regarder ici') };
  const ICON = {
    cast: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5.5"/><path d="M3 12.5a7 7 0 0 1 7 7M3 16a3.5 3.5 0 0 1 3.5 3.5"/><circle cx="3.6" cy="19.4" r=".6" fill="currentColor"/></svg>',
    tv: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20.5h8"/></svg>',
    here: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M11 18h2"/></svg>',
  };

  let current = null;     // the device the film is on, or null for this device
  let timers = [];
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  const active = () => current;

  function buttonHTML() {
    return `<button class="round" type="button" data-p="cast" data-focus aria-label="${tr('Diffuser sur un écran')}" aria-expanded="false">${ICON.cast}</button>`;
  }

  function layersHTML() {
    return `<div class="cast-sheet glass" role="dialog" aria-label="${tr('Diffuser sur un écran')}" hidden></div>
      <div class="cast-on" hidden><div class="cast-card glass">${ICON.tv}<p class="cast-label">${tr('En cours sur')}</p><p class="cast-name"></p>
        <p class="admin-sub">${tr('Cet appareil sert de télécommande.')}</p></div></div>
      <p class="cast-notice" role="status"></p>`;
  }

  const rowHTML = (d, on) => `<button type="button" class="cast-device" data-cast="${d.id}" data-focus aria-pressed="${on}">
      <span class="cast-icon">${d.id === 'here' ? ICON.here : ICON.tv}</span>
      <span class="cast-text"><b>${esc(d.name)}</b><span>${esc(d.kind ? `${d.kind} · ${d.note}` : d.note)}</span></span></button>`;

  function paintSheet(root, searching) {
    const sheet = root.querySelector('.cast-sheet');
    sheet.innerHTML = `<p class="ambiance-title">${tr('Diffuser sur un écran')}</p>
      ${searching ? '<p class="cast-search"><span class="cast-spinner" aria-hidden="true"></span>'+tr('Recherche des écrans de la maison…')+'</p>'
        : `<div class="cast-list">${[...DEVICES, HERE].map((d) => rowHTML(d, (current?.id ?? 'here') === d.id)).join('')}</div>`}`;
    if (!searching) sheet.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  function toggle(root, force) {
    if(window.KinoLive)return window.KinoScreens.toggle(force);
    const sheet = root.querySelector('.cast-sheet');
    const btn = root.querySelector('[data-p="cast"]');
    const open = force ?? sheet.hidden;
    sheet.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (!open) return;
    clearTimers();
    paintSheet(root, true);
    timers.push(setTimeout(() => { if (!sheet.hidden) paintSheet(root, false); }, SEARCH_MS));
  }

  function notice(root, text) {
    const n = root.querySelector('.cast-notice');
    n.textContent = text;
    n.classList.remove('is-on');
    void n.offsetWidth;   // restart the animation
    n.classList.add('is-on');
    timers.push(setTimeout(() => n.classList.remove('is-on'), NOTICE_MS));
  }

  function choose(root, id) {
    if(window.KinoLive)return window.KinoScreens.choose(id);
    const d = DEVICES.find((x) => x.id === id) || null;
    const was = current;
    current = d;
    toggle(root, false);
    root.classList.toggle('is-casting', Boolean(d));
    root.querySelector('[data-p="cast"]').classList.toggle('is-on', Boolean(d));
    root.querySelector('[data-p="cast"]').setAttribute('aria-label', d ? tr('Diffusé sur {name}. Changer d’écran',{name:d.name}) : tr('Diffuser sur un écran'));
    const on = root.querySelector('.cast-on');
    on.hidden = !d;
    if (d) on.querySelector('.cast-name').textContent = d.name;
    if (d && d !== was) notice(root, tr('Lecture sur {name}',{name:d.name}));
    if (!d && was) notice(root, tr('De retour sur cet appareil'));
    root.querySelector('[data-p="cast"]').focus({ preventScroll: true });
  }

  /** The player closed: this device takes the film back. */
  function stop() {
    clearTimers();
    current = null;
  }

  window.KinoCast = { buttonHTML, layersHTML, toggle, choose, active, stop };
})();
