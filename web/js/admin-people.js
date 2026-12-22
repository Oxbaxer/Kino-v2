// Kino v2 mockup: Serveur › « Personnes ». Each profile with plain switches (administrator, ask for titles, watch
// away from home, films for all ages only, an evening hour to stop), and « Inviter quelqu'un », which makes a
// one-time link. Choices are kept by rights.js and apply at once. The tabs Vue d’ensemble | Personnes | Réglages are shared with admin.js and admin-settings.js.
// API: window.KinoAdminPeople = { page(), tabs(view), limitText(person) }
(function () {
  'use strict';

  const { esc } = window.KinoArt;
  const TOAST_MS = 2600;
  const HOURS = [['none', tr('Sans limite')], ['21', '21 h'], ['22', '22 h']];

  const start = () => window.KinoProfiles.all.map((p) => window.KinoRights.of(p.id));

  /** One line saying what a profile may do, in plain words. Pure. */
  function limitText(p) {
    const parts = [
      ...(p.admin ? [tr('administrateur')] : []),
      p.ask ? tr('peut demander des titres') : tr('ne demande pas de titres'),
      p.away ? tr('regarde aussi hors de la maison') : tr('seulement à la maison'),
    ];
    if (p.kids) parts.push(tr('tout public seulement'));
    if (p.hour !== 'none') parts.push(tr('jusqu’à {hour} h',{hour:p.hour}));
    if (p.lock) parts.push(tr('code pour changer de profil'));
    const text = parts.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1) + '.';
  }

  function tabs(view) {
    return `<div class="segmented admin-tabs" role="group" aria-label="${tr('Serveur')}">
        <span class="segmented-lens" aria-hidden="true"></span>
        <button type="button" data-goto="#/serveur" data-focus aria-pressed="${!view}">${tr('Vue d’ensemble')}</button>
        <button type="button" data-goto="#/serveur/personnes" data-focus aria-pressed="${view === 'personnes'}">${tr('Personnes')}</button>
        <button type="button" data-goto="#/serveur/reglages" data-focus aria-pressed="${view === 'reglages'}">${tr('Réglages')}</button>
      </div>`;
  }

  const sw = (key, on, label) => `<button type="button" class="switch" role="switch" data-switch="${key}" data-focus aria-checked="${on}">
      <span class="switch-track" aria-hidden="true"><i></i></span><span>${label}</span></button>`;

  function personHTML(p) {
    const who = window.KinoProfiles.all.find((x) => x.id === p.id);
    const owner = who.owner;
    return `<li class="person glass" data-person="${p.id}">
        <div class="person-head">
          <span class="profile-face person-face" style="background:linear-gradient(135deg,#fff,${who.colour})">${esc(who.letter)}</span>
          <div><h2 class="person-name">${esc(who.name)}${owner ? ' <span class="admin-tag">'+tr('Propriétaire')+'</span>' : ''}</h2>
            <p class="admin-sub" data-summary>${owner ? tr('Propriétaire du serveur : toujours administrateur.') : limitText(p)}</p></div>
        </div>
        ${owner ? '' : `<div class="person-switches">
          ${sw('admin', p.admin, tr('Administrateur : voit et règle la page Serveur'))}
          ${sw('ask', p.ask, tr('Peut demander des films et des séries'))}
          ${sw('away', p.away, tr('Peut regarder hors de la maison'))}
          ${sw('kids', p.kids, tr('Films et séries tout public seulement'))}
          ${sw('lock', p.lock, tr('Code de la maison pour quitter ce profil'))}
          <div class="person-hour"><span>${tr('Regarder jusqu’à')}</span>
            <div class="filters" role="group" aria-label="${tr('Regarder jusqu’à')}">${HOURS.map(([v, l]) => `<button type="button" class="filter" data-hour="${v}" aria-pressed="${p.hour === v}">${l}</button>`).join('')}</div>
          </div>
        </div>`}
      </li>`;
  }

  function page() {
    const people = start();
    const html = `<header class="page-head admin-head">
        <h1 class="page-title">${tr('Serveur')}</h1>${tabs('personnes')}
      </header>
      <section class="admin-section">
        <div class="people-bar">
          <p class="admin-sub">${tr('Chaque profil a sa liste, son avancement et ses souhaits. Ici, ce que chacun peut faire.')}</p>
          <button class="btn glass glass--prime" type="button" data-invite>${tr('Inviter quelqu’un')}</button>
        </div>
        <div class="invite glass" data-invite-card hidden>
          <p><strong>${tr('Envoie ce lien à la personne.')}</strong> ${tr('Il marche une seule fois, pendant 7 jours. Elle choisit son nom et son mot de passe.')}</p>
          <div class="invite-link"><code data-link></code><button class="btn glass" type="button" data-copy>${tr('Copier')}</button></div>
        </div>
        <form class="lock-set glass" data-lock-form novalidate>
          <label for="lock-code"><strong>${tr('Code de la maison')}</strong><span class="admin-sub">${tr('4 chiffres. Il faut le taper pour quitter un profil verrouillé, comme Enfants.')}</span></label>
          <div class="lock-set-row"><input id="lock-code" class="lock-input" type="password" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]{4}" placeholder="••••" aria-describedby="lock-set-msg">
          <button class="btn glass" type="submit">${tr('Changer le code')}</button></div>
          <p class="admin-sub" id="lock-set-msg" data-lock-msg></p>
        </form>
        <ul class="people" role="list">${people.map(personHTML).join('')}</ul>
      </section>
      <p class="wishes-demo">${tr('Maquette : les réglages restent sur cet appareil, le lien d’invitation est inventé, et le code de départ est 1234.')}</p>`;
    return { html, ambient: window.KinoData.byId('mood'), mount: (view, setAmbient, signal) => mount(view, people, signal) };
  }

  function mount(view, people, signal) {
    let toastTimer = 0;
    signal?.addEventListener('abort', () => clearTimeout(toastTimer));
    const saved = (text) => {
      view.querySelector('.toast')?.remove();
      clearTimeout(toastTimer);
      view.insertAdjacentHTML('beforeend', `<div class="toast glass" role="status"><span>${esc(text)}</span></div>`);
      const el = view.querySelector('.toast');
      toastTimer = setTimeout(() => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 260); }, TOAST_MS);
    };

    view.querySelector('.people').addEventListener('click', (e) => {
      const li = e.target.closest('[data-person]');
      if (!li) return;
      const i = people.findIndex((p) => p.id === li.dataset.person);
      const s = e.target.closest('[data-switch]');
      const h = e.target.closest('[data-hour]');
      if (!s && !h) return;
      const change = s ? { [s.dataset.switch]: s.getAttribute('aria-checked') !== 'true' } : { hour: h.dataset.hour };
      people[i] = window.KinoRights.set(people[i].id, change);
      if (s) s.setAttribute('aria-checked', String(people[i][s.dataset.switch]));
      if (h) li.querySelectorAll('[data-hour]').forEach((b) => b.setAttribute('aria-pressed', String(b === h)));
      li.querySelector('[data-summary]').textContent = limitText(people[i]);
      saved(tr('Enregistré pour {name}.',{name:window.KinoProfiles.all.find((x) => x.id === people[i].id).name}));
    }, { signal });

    view.querySelector('[data-lock-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = view.querySelector('#lock-code');
      const msg = view.querySelector('[data-lock-msg]');
      if (!window.KinoLock.setCode(input.value.trim())) { msg.textContent = tr('Le code doit faire 4 chiffres.'); input.focus(); return; }
      input.value = '';
      msg.textContent = '';
      saved(tr('Code de la maison changé.'));
    }, { signal });

    const card = view.querySelector('[data-invite-card]');
    view.querySelector('[data-invite]').addEventListener('click', () => {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
      card.querySelector('[data-link]').textContent = `https://kino.exemple/#/invitation/${code}`;
      card.hidden = false;
      card.querySelector('[data-copy]').focus({ focusVisible: true });
    }, { signal });
    view.querySelector('[data-copy]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(card.querySelector('[data-link]').textContent);
        saved(tr('Lien copié. Colle-le dans un message.'));
      } catch {
        saved(tr('Copie impossible ici : sélectionne le lien et copie-le.'));
      }
    }, { signal });
  }

  window.KinoAdminPeople = { page, tabs, limitText };
})();
