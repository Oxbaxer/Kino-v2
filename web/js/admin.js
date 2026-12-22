// Kino v2 mockup: « Serveur », the owner's page, reached from the avatar. One sentence says whether all is well;
// then the disk, who is watching, the requests waiting for an answer (valider, or refuser with a plain reason),
// the downloads moving live, the health of each part in plain words, and updates. Demo data, kept in memory.
// API: window.KinoAdmin = { page(), locked(), statusText(pending, problems) }
(function () {
  'use strict';

  const { esc, poster } = window.KinoArt;
  const K = window.KinoCatalogue;
  const TICK_MS = 500;
  const LEAVE_MS = 420;
  const TOAST_MS = 4200;
  const CHECK_MS = 1400;

  const REASONS = [tr('Déjà dans la bibliothèque'), tr('Introuvable en bonne qualité'), tr('Pas pour cette maison')];
  const HEALTH = [
    [tr('Serveur'), tr('Répond normalement')],
    [tr('Téléchargements'), tr('Passent par le VPN')],
    [tr('Accès à distance'), tr('Ouvert, certificat valable 71 jours')],
    [tr('Sauvegarde'), tr('Faite cette nuit à 3 h 00')],
    [tr('Conversion vidéo'), tr('Carte graphique utilisée')],
  ];
  const WATCHING = [
    { who: 'Sam', where: tr('Télé du salon'), id: 'dune', p: 0.46, how: tr('Image d’origine')+' · 4K HDR' },
    { who: 'Alex', where: tr('Téléphone, en 4G'), id: 'frieren', p: 0.71, how: tr('Adaptée au réseau')+' · 720p' },
  ];

  // In memory: the demo starts the same each time the page opens.
  function fresh() {
    return {
      pending: [
        { id: 'c-perfectdays', who: 'Sam', when: 'il y a 12 min', open: false },
        { id: 'c-andor', who: 'Alex', when: tr('hier'), open: false, seasons: tr('Saison 2') },
      ],
      downloads: [
        { id: 'c-ghost', p: 0.64, speed: 8.4 },
        { id: 'c-slowhorses', p: 0.18, speed: 5.1, seasons: tr('Saison 4') },
      ],
    };
  }

  /** The one sentence at the top. */
  function statusText(pending, problems) {
    if (problems) return { tone: 'warn', text: problems === 1 ? tr('Une chose à regarder') : tr('{problems} choses à regarder',{problems}) };
    if (!pending) return { tone: 'good', text: tr('Tout va bien') };
    return { tone: 'good', text: `${tr('Tout va bien')} · ${tr('{x} ta réponse',{x:pending === 1 ? tr('une demande attend') : tr('{pending} demandes attendent',{pending})})}` };
  }

  const hm = (min) => (min >= 60 ? tr('{x} h {x2}',{x:Math.floor(min / 60),x2:String(Math.round(min % 60)).padStart(2, '0')}) : `${Math.max(1, Math.round(min))} min`);
  const titleOf = (id) => K.byId(id) || window.KinoData.byId(id);

  function watchingHTML() {
    return WATCHING.map((w) => {
      const t = window.KinoData.byId(w.id);
      return `<li class="admin-watch">
          <img src="${poster(t)}" alt="" width="40" height="60">
          <div><strong>${esc(w.who)}</strong> ${tr('regarde')} <em>${esc(t.title)}</em>
            <span class="admin-sub">${esc(w.where)} · ${esc(w.how)}</span>
            <span class="progress"><i style="--p:${w.p}"></i></span></div>
        </li>`;
    }).join('');
  }

  function pendingRow(r) {
    const t = titleOf(r.id);
    return `<li class="admin-row" data-row="${r.id}">
        <img class="admin-poster" src="${poster(t)}" alt="" width="56" height="84">
        <div class="admin-row-text">
          <strong>${esc(t.title)}</strong>${r.seasons ? ` <span class="admin-tag">${esc(r.seasons)}</span>` : ''}
          <span class="admin-sub">${tr('Demandé par {who}, {when}',{who:esc(r.who),when:esc(r.when)})} · ${t.year}</span>
          <div class="admin-reasons" ${r.open ? '' : 'hidden'}>
            <span class="admin-sub">${tr('Pourquoi ? {who} le verra.',{who:esc(r.who)})}</span>
            ${REASONS.map((x) => `<button type="button" class="filter" data-reason="${esc(x)}" data-focus>${esc(x)}</button>`).join('')}
          </div>
        </div>
        <div class="admin-row-actions">
          <button class="btn glass glass--prime" type="button" data-approve>${tr('Valider')}</button>
          <button class="btn glass" type="button" data-refuse aria-expanded="${r.open}">${tr('Refuser')}</button>
        </div>
      </li>`;
  }

  function downloadRow(d) {
    const t = titleOf(d.id);
    const done = d.p >= 1;
    const left = done ? tr('Prêt')+' · '+tr('ajouté à la bibliothèque') : `${Math.round(d.p * 100)} % · ${tr('{x} Mo/s',{x:d.speed.toFixed(1).replace('.', tr(','))})} · ${tr('encore {x}',{x:hm((1 - d.p) * 40)})}`;
    return `<li class="admin-row admin-dl${done ? ' is-done' : ''}" data-dl="${d.id}">
        <img class="admin-poster" src="${poster(t)}" alt="" width="56" height="84">
        <div class="admin-row-text">
          <strong>${esc(t.title)}</strong>${d.seasons ? ` <span class="admin-tag">${esc(d.seasons)}</span>` : ''}
          <span class="admin-sub" data-left>${left}</span>
          <span class="progress"><i style="--p:${Math.min(1, d.p)}"></i></span>
        </div>
      </li>`;
  }

  function page() {
    const s = fresh();
    const st = statusText(s.pending.length, 0);
    const lib = window.KinoData.titles;
    const films = lib.filter((t) => t.kind === 'film').length;
    const series = lib.length - films;
    const html = `<header class="page-head admin-head">
        <h1 class="page-title">${tr('Serveur')}</h1>
        ${window.KinoAdminPeople.tabs('')}
        <p class="admin-status is-${st.tone}" data-status role="status"><span class="admin-dot" aria-hidden="true"></span><span data-status-text>${st.text}</span></p>
        <button type="button" class="btn glass pending-jump" data-focus ${s.pending.length ? "" : "hidden"}>${tr('Voir les demandes ↓')}</button>
      </header>
      <div class="admin-grid">
        <section class="admin-card glass" aria-labelledby="a-lib">
          <h2 id="a-lib">${tr('Bibliothèque')}</h2>
          <p class="admin-big">${tr('{films} films',{films})} · ${tr('{series} séries',{series})}</p>
          <div class="admin-meter" role="meter" aria-valuemin="0" aria-valuemax="4" aria-valuenow="3.1" aria-label="${tr('Place utilisée sur le disque')}"><i style="--p:.775"></i></div>
          <p class="admin-sub">${tr('3,1 To utilisés sur 4 To')} · ${tr('il reste la place pour environ 90 films en 4K.')}</p>
        </section>
        <section class="admin-card glass" aria-labelledby="a-now">
          <h2 id="a-now">${tr('En ce moment')}</h2>
          <ul class="admin-list">${watchingHTML()}</ul>
        </section>
        <section class="admin-card glass" aria-labelledby="a-health">
          <h2 id="a-health">${tr('État')}</h2>
          <ul class="admin-list admin-health">${HEALTH.map(([n, d]) => `<li><span class="admin-dot" aria-hidden="true"></span><strong>${n}</strong><span class="admin-sub">${d}</span></li>`).join('')}</ul>
        </section>
        <section class="admin-card glass" aria-labelledby="a-up">
          <h2 id="a-up">${tr('Mises à jour')}</h2>
          <p class="admin-big">${tr('Kino est à jour')}</p>
          <p class="admin-sub" data-checked>Version 2026.12.20 · ${tr('vérifié il y a 3 h')}</p>
          <button class="btn glass" type="button" data-check>${tr('Vérifier maintenant')}</button>
        </section>
      </div>
      <section class="admin-section" aria-labelledby="a-pending">
        <h2 class="shelf-title" id="a-pending">${tr('Demandes à valider')} <span class="wishes-count" data-pending-count>${s.pending.length}</span></h2>
        <ul class="admin-rows" data-pending>${s.pending.map(pendingRow).join('')}</ul>
        <p class="admin-empty" data-pending-empty ${s.pending.length ? 'hidden' : ''}>${tr('Rien à valider. Les nouvelles demandes arriveront ici.')}</p>
      </section>
      <section class="admin-section" aria-labelledby="a-dl">
        <h2 class="shelf-title" id="a-dl">${tr('Téléchargements')}</h2>
        <ul class="admin-rows" data-downloads>${s.downloads.map(downloadRow).join('')}</ul>
      </section>
      <p class="wishes-demo">${tr('Maquette : les chiffres sont inventés et rien n’est envoyé à un vrai serveur.')}</p>`;
    return { html, ambient: window.KinoData.byId('dune'), mount: (view, setAmbient, signal) => mount(view, s, signal) };
  }

  function mount(view, s, signal) {
    const jump = view.querySelector('.pending-jump');
    jump.addEventListener('click', () => {
      const title = view.querySelector('#a-pending');
      title.tabIndex = -1;
      title.setAttribute('data-focus', '');
      title.focus({preventScroll:true});
      title.scrollIntoView({block:'start'});
    });
    const pendingList = view.querySelector('[data-pending]');
    const dlList = view.querySelector('[data-downloads]');
    let toastTimer = 0;
    const timers = new Set();
    const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
    const tick = setInterval(advance, TICK_MS);
    signal?.addEventListener('abort', () => { clearInterval(tick); clearTimeout(toastTimer); timers.forEach(clearTimeout); });

    function refreshStatus() {
      const st = statusText(s.pending.length, 0);
      const count = view.querySelector('[data-pending-count]');
      view.querySelector('[data-status-text]').textContent = st.text;
      jump.hidden = !s.pending.length;
      count.textContent = s.pending.length;
      count.classList.remove('is-bumped');
      void count.offsetWidth;
      count.classList.add('is-bumped');
      view.querySelector('[data-pending-empty]').hidden = s.pending.length > 0;
    }

    function toast(text) {
      view.querySelector('.toast')?.remove();
      clearTimeout(toastTimer);
      view.insertAdjacentHTML('beforeend', `<div class="toast glass" role="status"><span>${esc(text)}</span></div>`);
      const el = view.querySelector('.toast');
      toastTimer = setTimeout(() => { el.classList.add('is-leaving'); later(() => el.remove(), 260); }, TOAST_MS);
    }

    /** A row folds away; then the list and the count follow. Focus moves to the next row's first button. */
    function leave(id, then) {
      const row = pendingList.querySelector(`[data-row="${CSS.escape(id)}"]`);
      const next = row.nextElementSibling || row.previousElementSibling;
      const focused = row.contains(document.activeElement);
      row.classList.add('is-leaving');
      s.pending = s.pending.filter((r) => r.id !== id);
      later(() => {
        row.remove();
        refreshStatus();
        then?.();
        if (focused) (next?.querySelector('button') || view.querySelector('[data-check]'))?.focus({ focusVisible: true });
      }, window.KinoSpring.reduced() ? 0 : LEAVE_MS);
    }

    pendingList.addEventListener('click', (e) => {
      const row = e.target.closest('[data-row]');
      if (!row || row.classList.contains('is-leaving')) return;
      const r = s.pending.find((x) => x.id === row.dataset.row);
      const t = titleOf(r.id);
      if (e.target.closest('[data-approve]')) {
        leave(r.id, () => {
          const d = { id: r.id, p: 0, speed: 6.2, seasons: r.seasons };
          s.downloads.unshift(d);
          dlList.insertAdjacentHTML('afterbegin', downloadRow(d));
          dlList.firstElementChild.classList.add('is-new');
        });
        toast(tr('« {title} » validé : le téléchargement commence.',{title:t.title}));
      } else if (e.target.closest('[data-refuse]')) {
        r.open = !r.open;
        row.querySelector('.admin-reasons').hidden = !r.open;
        e.target.closest('[data-refuse]').setAttribute('aria-expanded', String(r.open));
        if (r.open) row.querySelector('[data-reason]').focus({ focusVisible: true });
      } else if (e.target.closest('[data-reason]')) {
        const why = e.target.closest('[data-reason]').dataset.reason;
        leave(r.id);
        toast(tr('Refusé : {who} verra « {why} ».',{who:r.who,why}));
      }
    }, { signal });

    function advance() {
      for (const d of s.downloads) {
        if (d.p >= 1) continue;
        d.speed = Math.max(2, d.speed + (Math.random() - 0.5) * 0.8);
        d.p = Math.min(1, d.p + d.speed / 1500);
        const row = dlList.querySelector(`[data-dl="${CSS.escape(d.id)}"]`);
        if (!row) continue;
        if (d.p >= 1) {
          row.outerHTML = downloadRow(d);
          dlList.querySelector(`[data-dl="${CSS.escape(d.id)}"]`).classList.add('is-arrived');
          continue;
        }
        row.querySelector('.progress i').style.setProperty('--p', d.p);
        row.querySelector('[data-left]').textContent = `${Math.round(d.p * 100)} % · ${tr('{x} Mo/s',{x:d.speed.toFixed(1).replace('.', tr(','))})} · ${tr('encore {x}',{x:hm((1 - d.p) * 40)})}`;
      }
    }

    const check = view.querySelector('[data-check]');
    check.addEventListener('click', () => {
      if (check.classList.contains('is-busy')) return;
      check.classList.add('is-busy');
      check.textContent = tr('Vérification…');
      later(() => {
        check.classList.remove('is-busy');
        check.textContent = tr('Vérifier maintenant');
        view.querySelector('[data-checked]').textContent = 'Version 2026.12.20 · '+tr('vérifié à l’instant, rien de nouveau');
      }, CHECK_MS);
    }, { signal });
  }

  /** A profile that is not an administrator asked for this page. */
  function locked() {
    const html = `<section class="page-head"><h1 class="page-title">${tr('Serveur')}</h1>
        <p class="admin-locked">${tr('Seuls les administrateurs voient cette page. Le propriétaire du serveur peut en nommer d’autres dans Serveur › Personnes.')}</p>
        <a class="btn glass" href="#/profils">${tr('Changer de profil')}</a></section>`;
    return { html, ambient: window.KinoData.byId('dune') };
  }

  window.KinoAdmin = { page, locked, statusText };
})();
