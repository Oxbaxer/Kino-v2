// Kino v2 mockup: Serveur › « Réglages ». The server's few real choices, each in plain words with what it does:
// how requests are accepted, the picture away from home, the nightly backup, updates, access from outside, and
// what to do when the disk fills up. Kept on this device (localStorage kino2.server); a toast says what changed.
// API: window.KinoAdminSettings = { page(), read(), explain(key, value) }
(function () {
  'use strict';

  const { esc } = window.KinoArt;
  const KEY = 'kino2.server';
  const TOAST_MS = 2800;
  const BACKUP_MS = 1800;
  const DEFAULTS = {
    approve: 'me', notify: true, away: 'auto', backup: true, backupHour: '3', updates: true, remote: true, diskWarn: '50', diskClean: false,
  };

  const CHOICES = {
    approve: [['me', tr('Chaque demande')], ['admins', tr('Toutes (sauf administrateurs)')], ['all', tr('Aucune')]],
    away: [['auto', tr('Automatique')], ['1080', tr('Haute')+' · 1080p'], ['720', tr('Moyenne')+' · 720p'], ['eco', tr('Économie')]],
    backupHour: [['2', '2 h'], ['3', '3 h'], ['4', '4 h']],
    diskWarn: [['25', '25 Go'], ['50', '50 Go'], ['100', '100 Go']],
  };

  function read() {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...DEFAULTS }; }
  }
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));

  /** What a choice does, in one plain sentence (shown under it and in the toast). Pure. */
  function explain(key, v) {
    switch (key) {
      case 'approve': return { me: tr('Chaque demande attend que tu la valides dans la vue d’ensemble.'),
        admins: tr('Les demandes des administrateurs partent tout de suite ; les autres attendent ta validation.'),
        all: tr('Toutes les demandes partent tout de suite, sans validation.') }[v];
      case 'notify': return v ? tr('Tu es prévenu dès qu’une demande arrive.') : tr('Pas de message : tu les verras en ouvrant cette page.');
      case 'away': return { auto: tr('Kino choisit selon la connexion de chacun.'), 1080: tr('Belle image, il faut une bonne connexion (environ 10 Mbit/s).'),
        720: tr('Bon compromis, pour la plupart des connexions (environ 4 Mbit/s).'), eco: tr('Pour la 4G et les petits forfaits (environ 1,5 Mbit/s).') }[v];
      case 'backup': return v ? tr('Tes réglages, comptes et listes sont copiés chaque nuit. Les films ne sont pas copiés.') : tr('Aucune sauvegarde automatique : pense à en faire une de temps en temps.');
      case 'backupHour': return tr('La sauvegarde se fait à {v} h, quand personne ne regarde.',{v});
      case 'updates': return v ? tr('Kino se met à jour la nuit, après la sauvegarde. Rien à faire.') : tr('Kino te propose les mises à jour ; tu choisis quand les installer.');
      case 'remote': return v ? tr('Ta famille peut regarder hors de la maison, selon les droits de chacun.') : tr('Kino ne marche qu’à la maison, sur ton réseau.');
      case 'diskWarn': return tr('Tu es prévenu quand il reste moins de {v} Go sur le disque.',{v});
      case 'diskClean': return v ? tr('Les films vus par tout le monde depuis plus de 6 mois sont supprimés tout seuls quand le disque est presque plein. Ceux de « Ma liste » sont gardés.') : tr('Rien n’est jamais supprimé tout seul.');
      default: return '';
    }
  }

  const sw = (key, on, label) => `<button type="button" class="switch" role="switch" data-key="${key}" data-focus aria-checked="${on}">
      <span class="switch-track" aria-hidden="true"><i></i></span><span>${label}</span></button>`;
  const chips = (key, value, label) => `<div class="filters" role="group" aria-label="${esc(label)}">${CHOICES[key].map(([v, l]) =>
      `<button type="button" class="filter" data-key="${key}" data-value="${v}" aria-pressed="${value === v}">${esc(l)}</button>`).join('')}</div>`;
  const note = (key, value) => `<p class="admin-sub setting-note" data-note="${key}">${esc(explain(key, value))}</p>`;

  function card(id, title, body) {
    return `<section class="admin-card glass setting-card" aria-labelledby="set-${id}"><h2 id="set-${id}">${title}</h2>${body}</section>`;
  }

  function page() {
    const s = read();
    const html = `<header class="page-head admin-head">
        <h1 class="page-title">${tr('Serveur')}</h1>${window.KinoAdminPeople.tabs('reglages')}
      </header>
      <div class="admin-grid settings-grid">
        ${card('req', tr('Demandes'), `<p class="setting-lead">${tr('Je valide :')}</p>${chips('approve', s.approve, tr('Je valide'))}${note('approve', s.approve)}
          ${sw('notify', s.notify, tr('Me prévenir quand une demande arrive'))}${note('notify', s.notify)}`)}
        ${card('away', tr('Image hors de la maison'), `<p class="setting-lead">${tr('À la maison, l’image est toujours la meilleure. Dehors :')}</p>
          ${chips('away', s.away, tr('Image hors de la maison'))}${note('away', s.away)}`)}
        ${card('backup', tr('Sauvegarde'), `${sw('backup', s.backup, tr('Sauvegarder chaque nuit'))}
          <div class="setting-sub" data-when="backup" ${s.backup ? '' : 'hidden'}>${chips('backupHour', s.backupHour, tr('Heure de la sauvegarde'))}${note('backupHour', s.backupHour)}</div>
          ${note('backup', s.backup)}
          <p class="setting-last" data-last>${tr('Dernière sauvegarde : cette nuit à {backupHour} h 02',{backupHour:s.backupHour})} · 48 Mo</p>
          <button class="btn glass" type="button" data-backup>${tr('Sauvegarder maintenant')}</button>`)}
        ${card('upd', tr('Mises à jour'), `<p class="admin-big">${tr('Kino est à jour')}</p>
          ${sw('updates', s.updates, tr('Installer toutes seules la nuit'))}${note('updates', s.updates)}`)}
        ${card('remote', tr('Accès hors de la maison'), `${sw('remote', s.remote, tr('Ouvrir Kino hors de la maison'))}${note('remote', s.remote)}
          <p class="setting-last" data-when="remote" ${s.remote ? '' : 'hidden'}><span class="admin-dot is-good" aria-hidden="true"></span> ${tr('Joignable à l’adresse')} <b>kino.exemple</b></p>`)}
        ${card('disk', tr('Place sur le disque'), `<p class="setting-lead">${tr('Me prévenir quand il reste moins de :')}</p>
          ${chips('diskWarn', s.diskWarn, tr('Seuil de place'))}${note('diskWarn', s.diskWarn)}
          ${sw('diskClean', s.diskClean, tr('Faire de la place tout seul'))}${note('diskClean', s.diskClean)}`)}
      </div>
      <p class="wishes-demo">${tr('Maquette : ces réglages restent sur cet appareil et ne changent rien d’autre.')}</p>`;
    return { html, ambient: window.KinoData.byId('stalker'), mount };
  }

  function mount(view, setAmbient, signal) {
    let s = read();
    let toastTimer = 0;
    const timers = [];
    signal.addEventListener('abort', () => { clearTimeout(toastTimer); timers.forEach(clearTimeout); });
    const toast = (text) => {
      view.querySelector('.toast')?.remove();
      clearTimeout(toastTimer);
      view.insertAdjacentHTML('beforeend', `<div class="toast glass" role="status"><span>${esc(text)}</span></div>`);
      const el = view.querySelector('.toast');
      toastTimer = setTimeout(() => { el.classList.add('is-leaving'); timers.push(setTimeout(() => el.remove(), 260)); }, TOAST_MS);
    };

    view.querySelector('.settings-grid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-key]');
      if (!b) return;
      const key = b.dataset.key;
      const value = b.dataset.value ?? b.getAttribute('aria-checked') !== 'true';
      if (s[key] === value) return;
      s = { ...s, [key]: value };
      save(s);
      if (b.dataset.value) view.querySelectorAll(`[data-key="${key}"]`).forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      else b.setAttribute('aria-checked', String(value));
      const n = view.querySelector(`[data-note="${key}"]`);
      if (n) n.textContent = explain(key, value);
      view.querySelectorAll(`[data-when="${key}"]`).forEach((el) => { el.hidden = !value; });
      toast(explain(key, value));
    }, { signal });

    view.querySelector('[data-backup]').addEventListener('click', (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      b.textContent = tr('Sauvegarde en cours…');
      timers.push(setTimeout(() => {
        b.disabled = false;
        b.textContent = tr('Sauvegarder maintenant');
        view.querySelector('[data-last]').textContent = tr('Dernière sauvegarde : à l’instant')+' · 48 Mo';
        toast(tr('Sauvegarde faite.'));
      }, BACKUP_MS));
    }, { signal });
  }

  window.KinoAdminSettings = { page, read, explain };
})();
