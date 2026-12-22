// Kino v2 mockup: « Qui regarde ? ». The avatar at the top right opens it; choosing a profile flies its circle into
// the corner (View Transition) and opens the home page. Only administrators (rights.js) see the shield that leads to « Serveur ».
// The choice is kept on this device (store.js, localStorage kino2.profile); each profile keeps its own data there.
// API: window.KinoProfiles = { all, current(), page(), paintDock(), takeMorph() }
(function () {
  'use strict';

  const { esc } = window.KinoArt;
  const all = [
    { id: 'toi', name: tr('Toi'), letter: 'T', colour: '#f0a35e', owner: true },
    { id: 'sam', name: 'Sam', letter: 'S', colour: '#7fb6e8' },
    { id: 'alex', name: 'Alex', letter: 'A', colour: '#b993e6' },
    { id: 'enfants', name: tr('Enfants'), letter: 'E', colour: '#7fd6a4' },
  ];
  let morph = false;   // set on a choice; the router names the dock's avatar once, for the flight

  const current = () => all.find((p) => p.id === window.KinoStore.profile()) || all[0];
  const face = (p) => `background:linear-gradient(135deg,#fff,${p.colour})`;

  /** The dock's avatar shows the profile in use; the shield (Administration) shows only to administrators. */
  function paintDock() {
    const p = current();
    const shield = document.querySelector('.dock [data-admin]');
    if (shield) {
      shield.hidden = !window.KinoRights.isAdmin(p.id);
      const here = location.hash.startsWith('#/serveur');
      here ? shield.setAttribute('aria-current', 'page') : shield.removeAttribute('aria-current');
    }
    const a = document.querySelector('.dock .avatar');
    if (!a) return;
    a.textContent = p.letter;
    if (p.image) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = p.image;
      img.onerror = () => img.remove();
      a.append(img);
    }
    a.setAttribute('style', `${face(p)};${a.style.viewTransitionName ? `view-transition-name:${a.style.viewTransitionName}` : ''}`);
    a.setAttribute('aria-label', tr('Profil : {name}. Changer de profil',{name:p.name}));
  }

  /** True once after a choice: the router then gives the dock's avatar the flight's name. */
  function takeMorph() {
    const m = morph;
    morph = false;
    return m;
  }

  function page() {
    const me = current();
    const html = `<section class="profiles" aria-labelledby="profiles-title">
        <h1 class="profiles-title" id="profiles-title">${tr('Qui regarde ?')}</h1>
        <ul class="profiles-list" role="list">
          ${all.map((p) => `<li><button type="button" class="profile" data-profile="${p.id}" data-focus aria-pressed="${p === me}">
              <span class="profile-face" style="${face(p)}">${esc(p.letter)}</span>
              <span class="profile-name">${esc(p.name)}</span></button></li>`).join('')}
        </ul>
        <p class="profiles-note" ${window.KinoLive?"hidden":""}>${tr('Chacun a sa liste, son avancement, son journal et ses souhaits.')}</p>
        <div class="profiles-links"><a class="btn glass profiles-journal" href="#/journal">${tr('Mon journal')}</a>
          <a class="btn glass profiles-journal" href="#/preferences">${tr('Mes préférences')}</a></div>
      </section>`;
    return { html, ambient: window.KinoData.byId('mood'), mount };
  }

  function mount(view, setAmbient, signal) {
    view.querySelector('.profiles-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-profile]');
      if (!b) return;
      // A locked profile (Enfants) asks for the household code before going to another one.
      if (b.dataset.profile !== window.KinoStore.profile() && window.KinoRights.mine().lock && !(await window.KinoLock.ask(b))) return;
      if (signal.aborted) return;
      window.KinoStore.use(b.dataset.profile);
      morph = Boolean(document.startViewTransition) && !window.KinoSpring.reduced();
      if (morph) b.querySelector('.profile-face').style.viewTransitionName = 'me-avatar';
      location.hash = '#/';
    }, { signal });
  }

  addEventListener('kino:rights', paintDock);   // made or unmade administrator: the shield follows at once

  window.KinoProfiles = { all, current, page, paintDock, takeMorph };
})();
