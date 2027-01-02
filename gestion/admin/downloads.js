// Kino admin: section "downloads" (Téléchargements).
// One line of figures (speeds, free space, VPN), the filters, then the list itself (downloads-list.js): a line per download,
// a series gathered as one, several lines ticked at once, and the details of the line in hand at the bottom.
// Talks to the requests service through window.KinoRequests.downloads (services/requests/downloads.mjs).
(function () {
  'use strict';

  const R = window.KinoRequests;
  const L = window.KinoDownloadsList;
  const { t, n } = window.KinoI18n;
  const LOCALE = window.KinoI18n.locale;
  const ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10"/><path d="m8 10 4 4 4-4"/><path d="M4 18h16"/><path d="M4 21h10"/></svg>';
  const TITLE = t('Téléchargements');
  const INTRO = t('Suis tes téléchargements et tes partages. Clique sur une ligne pour le détail, coche-en plusieurs pour agir en une fois.');
  const SEEDING = [
    { value: 1, label: t('1 jour') }, { value: 2, label: t('2 jours') }, { value: 7, label: t('1 semaine') },
    { value: 14, label: t('2 semaines') }, { value: 30, label: t('1 mois') }, { value: 0, label: t('Sans limite') },
  ];
  const SEEDING_HINT = t('Le fichier partagé est le même que celui de ta bibliothèque : partager plus longtemps ne prend aucune place en plus, mais occupe l’envoi de ta connexion (celui qui sert aussi à regarder Kino hors de chez toi). Les sites privés demandent souvent de partager un minimum : regarde leur règlement.');
  const REFRESH_MS = 5000;
  const VPN = { connected: [t('VPN connecté'), 'ok'], firewalled: [t('VPN limité (sans port)'), 'warn'], disconnected: [t('VPN coupé'), 'bad'] };
  const LOW_GB = 30;
  const FILTERS = [
    { id: 'all', label: t('Tout'), keep: () => true },
    { id: 'active', label: t('En cours'), keep: (d) => !d.done },
    { id: 'stalled', label: t('Bloqués'), keep: (d) => L.isStalled(d) },
    { id: 'shared', label: t('Partagés'), keep: (d) => d.done },
  ];
  const intFR = new Intl.NumberFormat(LOCALE);

  // { items, vpn, speedMode, freeGb, fastGb, busy: Set, globalBusy, seedingDays, limits, fast,
  //   filter, query, sort, dir, open: id | null, chosen: Set of ids, closed: Set of series folded }
  let state = null;

  const ui = () => window.KinoAdmin.ui;
  function norm(text) {
    return String(text || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  }

  const shown = () => {
    const q = norm(state.query.trim());
    const { keep } = FILTERS.find((f) => f.id === state.filter);
    return state.items.filter((d) => keep(d) && (!q || norm(`${d.title} ${d.release}`).includes(q)));
  };
  const inGroup = (key) => L.entries(shown()).find((e) => e.key === key)?.items || [];
  const chosen = () => state.items.filter((d) => state.chosen.has(d.id));
  const canStop = (d) => !(d.done && d.inQueue);   // being filed in the library: left alone

  // ---------- Rendering ----------

  function statusHTML() {
    const sum = (field) => state.items.reduce((total, d) => total + (Number(d[field]) || 0), 0);
    const active = state.items.filter((d) => !d.done).length;
    const figure = (value, label, cls = '', icon = '') => `<div class="${cls}">${icon && L.icon(icon)}<b>${ui().esc(value)}</b><span>${ui().esc(label)}</span></div>`;
    const space = (gb, label) => (gb == null ? '' : figure(t('{size} Go', { size: intFR.format(gb) }), label, gb < LOW_GB ? 'dl-t-bad' : ''));
    const [vpn, tone] = VPN[state.vpn] || [t('VPN inconnu'), 'off'];
    const limited = state.speedMode === 'limited';
    return `<div class="dl-status">
      ${figure(L.speed(sum('speed')), n(active, '{n} à terminer', '{n} à terminer'), 'dl-t-dl', 'down')}
      ${figure(L.speed(sum('upSpeed')), n(state.items.length - active, '{n} partagé', '{n} partagés'), 'dl-t-ok', 'up')}
      ${space(state.freeGb, state.fastGb == null ? t('libres') : t('libres · bibliothèque'))}
      ${space(state.fastGb, t('libres · disque rapide'))}
      <div class="dl-vpn"><span class="dl-state dl-t-${tone}">${vpn}</span></div>
      ${state.speedMode ? `<button type="button" class="btn glass${limited ? ' glass--prime' : ''}" data-dl="speed" data-ref="" aria-haspopup="dialog">${limited ? t('Débit réduit') : t('Réduire le débit')}</button>` : ''}
    </div>`;
  }

  const barButton = (act, label, icon = '', cls = '') => `<button type="button" class="btn glass ${cls}" data-dl="${act}" data-ref="">${icon && L.icon(icon)}${ui().esc(label)}</button>`;

  function chosenBarHTML() {
    const list = chosen();
    const acts = [
      list.some((d) => !d.done && d.state === 'paused') ? barButton('resume-chosen', t('Reprendre'), 'resume') : '',
      list.some((d) => !d.done && d.state !== 'paused') ? barButton('pause-chosen', t('Pause'), 'pause') : '',
      list.some(canStop) ? barButton('remove-chosen', list.every((d) => d.done) ? t('Arrêter le partage') : t('Retirer'), 'close', 'dl-bad') : '',
      barButton('check-none', t('Annuler')),
    ];
    return `<strong role="status">${ui().esc(n(list.length, '{n} choisi', '{n} choisis'))} · ${ui().esc(L.size(list.reduce((total, d) => total + d.size, 0)))}</strong><div class="dl-bar-end">${acts.join('')}</div>`;
  }

  function barHTML() {
    if (state.globalBusy) return `<span class="dl-wait">${t('Action en cours…')}</span>`;
    if (chosen().length) return chosenBarHTML();
    const e = ui().esc;
    const filters = FILTERS.map((f) => `<button type="button" data-dl="filter" data-ref="${f.id}" aria-pressed="${state.filter === f.id}">${e(f.label)} <small>${state.items.filter(f.keep).length}</small></button>`).join('');
    const sorts = L.SORTS.map((o) => `<option value="${o.key}"${state.sort === o.key ? ' selected' : ''}>${e(o.label)}</option>`).join('');
    const acts = state.filter === 'shared'
      ? [state.items.some((d) => d.done && !d.inQueue) ? barButton('clear-shared', t('Arrêter tous les partages')) : '']
      : [state.items.some((d) => !d.done && d.state !== 'paused') ? barButton('pause-all', t('Tout en pause'), 'pause') : '',
        state.items.some((d) => !d.done && d.state === 'paused') ? barButton('resume-all', t('Tout reprendre'), 'resume') : ''];
    return `<div class="dl-filters" role="group" aria-label="${e(t('Filtrer les téléchargements'))}">${filters}</div>
      <input class="dl-search" type="search" placeholder="${e(t('Filtrer par titre…'))}" value="${e(state.query)}" aria-label="${e(t('Filtrer par titre'))}">
      <select class="dl-order" aria-label="${e(t('Trier par'))}">${sorts}</select>
      <div class="dl-bar-end">${acts.join('')}</div>`;
  }

  function listHTML() {
    const list = shown();
    if (list.length) return `<div class="dl-list">${L.tableHTML(list, state)}</div>`;
    return `<p class="adm-hint dl-none">${state.items.length ? t('Aucun téléchargement ne correspond à ce filtre.') : t('Rien ne se télécharge ni ne se partage en ce moment.')}</p>`;
  }

  function detailHTML() {
    const d = state.items.find((x) => x.id === state.open);
    return d ? L.detailHTML(d, { busy: state.busy.has(d.id), endless: state.seedingDays === 0 }) : '';
  }

  function seedingCard() {
    const u = ui();
    if (state.seedingDays === null) return '';
    return u.card({
      title: t('Durée de partage automatique'),
      intro: t('Combien de temps un fichier terminé reste partagé avant que Kino l’arrête et fasse le ménage dans Téléchargements.'),
      body: `${u.select({ id: 'seeding-days', label: t('Partager pendant'), value: state.seedingDays, options: SEEDING, hint: SEEDING_HINT })}
        <div class="req-adm-actions">${u.button({ label: t('Enregistrer'), action: 'save-seeding' })}</div>`,
    });
  }

  /** How many at once: each limit has its switch, and its number only while it is on. */
  function limitsCard() {
    const u = ui();
    const l = state.limits;
    if (!l) return '';
    const one = (id, label, hint, count, start) => `${u.toggle({ id: `${id}-on`, label, hint, checked: count > 0 })}
      <div data-dl-limit="${id}-on"${count > 0 ? '' : ' hidden'}>${u.field({ id, label: t('Combien en même temps ?'), type: 'number', min: 1, max: 100, value: count || start })}</div>`;
    return u.card({
      title: t('Nombre de téléchargements en même temps'),
      intro: t('Avec une limite, les premiers finissent plus vite et les suivants attendent leur tour. Sans limite, tout démarre tout de suite et se partage ta connexion.'),
      body: `${one('dl-max', t('Limiter les téléchargements'), '', l.downloads, 5)}
        ${one('dl-max-shares', t('Limiter les partages'), t('Les fichiers terminés que tu partages avec les autres.'), l.shares, 5)}
        ${u.toggle({ id: 'dl-skip', label: t('Ne pas compter ceux qui n’avancent pas'), hint: t('Un téléchargement bloqué, faute de partageurs, laisse alors sa place au suivant.'), checked: l.skipStalled })}
        <div class="req-adm-actions">${u.button({ label: t('Enregistrer'), action: 'save-limits' })}</div>`,
    });
  }

  const PARTS = { status: statusHTML, bar: barHTML, list: listHTML, detail: detailHTML };
  const keyOf = (el) => `${el.dataset.dl}|${el.dataset.ref}`;

  /** Draws the page, or the parts named. The control in hand keeps the keyboard and the remote; a field being filled is left alone. */
  function draw(view, parts = Object.keys(PARTS)) {
    if (!view.querySelector('[data-dl-part]')) {
      view.innerHTML = `${ui().header({ title: TITLE, intro: INTRO })}<div class="dl-body">${Object.keys(PARTS).map((p) => `<div class="dl-${p === 'bar' ? 'bar' : `part-${p}`}" data-dl-part="${p}"></div>`).join('')}</div><div data-dl-limits>${limitsCard()}</div><div data-dl-fast>${window.KinoAdminFast.cardHTML(ui(), state.fast)}</div><div data-dl-seeding>${seedingCard()}</div>`;
    }
    for (const name of parts) {
      const part = view.querySelector(`[data-dl-part="${name}"]`);
      const held = part.contains(document.activeElement) ? document.activeElement : null;
      if (held?.matches('.dl-search, .dl-order')) continue;
      part.innerHTML = PARTS[name]();
      if (held?.dataset.dl) control(view, held.dataset.dl, held.dataset.ref)?.focus({ preventScroll: true });
    }
  }
  const control = (view, act, ref) => [...view.querySelectorAll('[data-dl]')].find((el) => keyOf(el) === `${act}|${ref}`);

  /** The service ends a whole season's title with « · saison 1 »: only that part is put in the interface's language. */
  const withSeason = (items) => (items || []).map((d) => ({ ...d, title: String(d.title).replace(/saisons? \d+(?: à \d+)?$/, (part) => window.KinoI18n.heard(part)) }));

  // ---------- Actions ----------

  async function refresh(view) {
    const out = await R.downloads.list();
    if (!view.isConnected) return;
    state.items = withSeason(out.items);
    state.vpn = out.vpn;
    state.speedMode = out.speedMode ?? state.speedMode;
    state.freeGb = out.freeGb ?? state.freeGb;
    state.fastGb = out.fastGb ?? null;
    const still = new Set(state.items.map((d) => d.id));
    state.chosen = new Set([...state.chosen].filter((id) => still.has(id)));
    if (!still.has(state.open)) state.open = null;
    draw(view);
  }

  async function confirmRemove(d, changeSource) {
    if (d.done) {
      return ui().confirm({
        title: t('Arrêter le partage de {title} ?', { title: L.nameOf(d) }), confirmLabel: t('Arrêter le partage'),
        text: t('Le fichier reste dans ta bibliothèque : seule la copie partagée du dossier Téléchargements est enlevée.'),
      });
    }
    return ui().confirm({
      title: changeSource ? t('Changer de source pour {title} ?', { title: L.nameOf(d) }) : t('Retirer {title} ?', { title: L.nameOf(d) }),
      danger: !changeSource,
      confirmLabel: changeSource ? t('Retirer et choisir une source') : t('Retirer'),
      text: changeSource
        ? t('Ce téléchargement bloqué va être arrêté et mis de côté, puis Kino t’ouvre directement la page Demandes pour choisir une autre source.')
        : t('Le téléchargement s’arrête pour de bon et ce qui est déjà téléchargé est effacé. La demande revient « à valider » pour choisir une autre source ou la refuser.'),
    });
  }

  async function act(view, id, action) {
    const d = state.items.find((x) => x.id === id);
    if (!d || state.busy.has(id)) return;
    const changeSource = action === 'change-source';
    const apiAction = changeSource ? 'remove' : action;
    if ((apiAction === 'remove') && !(await confirmRemove(d, changeSource))) return;
    state.busy.add(id);
    draw(view);
    try {
      await R.downloads[apiAction](id);
      const named = { title: L.nameOf(d) };
      const done = {
        pause: t('{title} est en pause.', named),
        resume: t('{title} reprend.', named),
        top: t('{title} passe en priorité.', named),
        reannounce: t('{title} relance la recherche de partageurs.', named),
        remove: d.done ? t('{title} n’est plus partagé.', named) : t('{title} est retiré.', named),
      };
      ui().toast(done[apiAction], 'good');
      if (changeSource) {
        location.hash = '#/admin/requests';
        return;
      }
    } catch (err) {
      ui().toast(err.message, 'bad');
    } finally {
      state.busy.delete(id);
    }
    await refresh(view).catch(() => draw(view));
  }

  /** The same thing on several lines, one after the other; those already that way, or being filed, are skipped. */
  async function actMany(view, list, action) {
    const fits = { pause: (d) => !d.done && d.state !== 'paused', resume: (d) => !d.done && d.state === 'paused', remove: canStop }[action];
    const todo = list.filter((d) => fits(d) && !state.busy.has(d.id));
    if (!todo.length) return;
    if (action === 'remove') {
      const shares = todo.every((d) => d.done);
      const ok = await ui().confirm({
        title: shares ? n(todo.length, 'Arrêter {n} partage ?', 'Arrêter {n} partages ?') : n(todo.length, 'Retirer {n} téléchargement ?', 'Retirer {n} téléchargements ?'),
        confirmLabel: shares ? t('Arrêter le partage') : t('Retirer'), danger: !shares,
        text: shares ? t('Tes films et séries restent dans ta bibliothèque : seules les copies partagées sont enlevées.')
          : t('Ce qui n’est pas terminé est effacé, et les demandes reviennent « à valider ». Ce qui est déjà dans ta bibliothèque y reste.'),
      });
      if (!ok) return;
    }
    todo.forEach((d) => state.busy.add(d.id));
    state.chosen = new Set();
    draw(view);
    let done = 0;
    let failure = null;
    for (const d of todo) {
      try { await R.downloads[action](d.id); done += 1; } catch (err) { failure = err; }
      state.busy.delete(d.id);
    }
    if (failure) ui().toast(t('{done} sur {total} : {error}', { done, total: todo.length, error: failure.message }), 'bad');
    else {
      ui().toast({
        pause: () => n(done, '{n} téléchargement mis en pause.', '{n} téléchargements mis en pause.'),
        resume: () => n(done, '{n} téléchargement repris.', '{n} téléchargements repris.'),
        remove: () => n(done, '{n} élément enlevé de la liste.', '{n} éléments enlevés de la liste.'),
      }[action](), 'good');
    }
    await refresh(view).catch(() => draw(view));
  }

  async function actGlobal(view, action) {
    if (state.globalBusy) return;
    if (action === 'clear-shared') {
      const ok = await ui().confirm({
        title: t('Arrêter tous les partages terminés ?'),
        confirmLabel: t('Arrêter tous les partages'),
        text: t('Tous les fichiers déjà rangés dans ta bibliothèque seront retirés de la liste de partage. Ta bibliothèque n’est pas touchée.'),
      });
      if (!ok) return;
    }
    state.globalBusy = true;
    draw(view);
    try {
      if (action === 'pause-all') {
        const res = await R.downloads.pauseAll();
        ui().toast(res.count ? n(res.count, '{n} téléchargement mis en pause.', '{n} téléchargements mis en pause.') : t('Rien à mettre en pause.'), 'good');
      } else if (action === 'resume-all') {
        const res = await R.downloads.resumeAll();
        ui().toast(res.count ? n(res.count, '{n} téléchargement repris.', '{n} téléchargements repris.') : t('Rien à reprendre.'), 'good');
      } else if (action === 'clear-shared') {
        const res = await R.downloads.clearShared();
        ui().toast(res.count ? n(res.count, '{n} partage arrêté.', '{n} partages arrêtés.') : t('Aucun partage à arrêter.'), 'good');
      }
    } catch (err) {
      ui().toast(err.message, 'bad');
    } finally {
      state.globalBusy = false;
    }
    await refresh(view).catch(() => draw(view));
  }

  /** What a field of the speed menu holds, in bytes per second: 0 when empty (no limit), null when it cannot be read. */
  const speedOf = (row) => { const input = row.querySelector('input'); return input.validity.badInput ? null : L.toSpeed(input.value, row.dataset.unit); };
  function readSpeeds(dialog) {
    const [down, up] = [...dialog.querySelectorAll('.dl-speed')].map(speedOf);
    if (down === null || up === null) return { error: t('Choisis une vitesse d’au moins 50 Ko/s (0,05 Mo/s), ou laisse la case vide.') };
    if (!down && !up) return { error: t('Choisis au moins une vitesse, ou garde le débit normal.') };
    return { limited: true, down, up };
  }
  // The unit chosen for each speed, kept on this device.
  const unitKey = (id) => `kino.${id}.unit`;
  function unitOf(id) { try { return localStorage.getItem(unitKey(id)) === 'ko' ? 'ko' : 'mo'; } catch { return 'mo'; } }

  function speedRow(id, label, bytes) {
    const unit = unitOf(id);
    const choice = ([key, { label: name }]) => `<button type="button" class="dl-unit-one" data-unit-to="${key}" data-focus aria-pressed="${key === unit}" aria-label="${ui().esc(t('Unité : {name}', { name }))}">${ui().esc(name)}</button>`;
    return `<div class="dl-speed" data-unit="${unit}" data-bytes="${bytes}">${ui().field({ id, label, type: 'number', value: L.fromSpeed(bytes, unit), placeholder: t('Sans limite') })}
      <div class="dl-unit" role="group" aria-label="${ui().esc(label)}">${Object.entries(L.UNITS).map(choice).join('')}</div></div>`;
  }

  /** Another unit: the speed Kino had filled in is converted; a number typed stays as it is, it is what was meant. */
  function chooseUnit(e) {
    const to = e.target.closest?.('[data-unit-to]')?.dataset.unitTo;
    if (!to) return;
    const row = e.target.closest('.dl-speed');
    const input = row.querySelector('input');
    const bytes = Number(row.dataset.bytes);
    if (input.value === L.fromSpeed(bytes, row.dataset.unit)) input.value = L.fromSpeed(bytes, to);
    row.dataset.unit = to;
    row.querySelectorAll('[data-unit-to]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.unitTo === to)));
    try { localStorage.setItem(unitKey(input.id), to); } catch { /* private mode: only this time */ }
  }

  const speedSaid = ({ limited, down, up }) => (!limited ? t('Mode débit normal rétabli.')
    : down && up ? t('Débit réduit : {down} en réception et {up} en envoi, au plus.', { down: L.speed(down), up: L.speed(up) })
      : down ? t('Débit réduit : {down} en réception, au plus.', { down: L.speed(down) }) : t('Débit réduit : {up} en envoi, au plus.', { up: L.speed(up) }));

  /** The menu of « Réduire le débit »: the speeds wanted, or back to normal. */
  async function askSpeed(view, ctx) {
    try {
      const now = await R.downloads.speed();
      if (!ctx.isCurrent()) return;
      const wanted = await ui().form({
        title: now.limited ? t('Débit réduit') : t('Réduire le débit'),
        text: t('Kino ne dépassera pas ces vitesses, tous les téléchargements réunis. Laisse une case vide pour ne pas la limiter.'),
        body: `<div class="dl-speeds">${speedRow('dl-speed-down', t('Réception'), now.down)}${speedRow('dl-speed-up', t('Envoi'), now.up)}</div>`,
        confirmLabel: now.limited ? t('Enregistrer') : t('Réduire|débit'), other: now.limited ? t('Remettre le débit normal') : '', read: readSpeeds, onClick: chooseUnit,
      });
      if (!wanted) return;
      const set = await R.downloads.setSpeed(wanted === 'other' ? { limited: false } : wanted);
      state.speedMode = set.limited ? 'limited' : 'normal';
      ui().toast(speedSaid(set), 'good');
      if (ctx.isCurrent()) draw(view, ['status']);
    } catch (err) {
      if (ctx.isCurrent()) ui().toast(err.message, 'bad');
    }
  }

  async function saveLimits(view) {
    const on = (id) => view.querySelector(`#${id}`).checked;
    const count = (id) => (on(`${id}-on`) ? Number(view.querySelector(`#${id}`).value) : 0);
    const values = { downloads: count('dl-max'), shares: count('dl-max-shares'), skipStalled: on('dl-skip') };
    const fine = (id, value) => !on(`${id}-on`) || (Number.isInteger(value) && value >= 1 && value <= 100);
    if (!fine('dl-max', values.downloads) || !fine('dl-max-shares', values.shares)) {
      ui().toast(t('Choisis un nombre entre 1 et 100, ou enlève la limite.'), 'bad');
      return;
    }
    try {
      state.limits = await R.downloads.setLimits(values);
      view.querySelector('[data-dl-limits]').innerHTML = limitsCard();
      ui().toast(state.limits.downloads ? n(state.limits.downloads, 'C’est noté : {n} téléchargement à la fois.', 'C’est noté : {n} téléchargements à la fois.') : t('C’est noté : plus de limite de téléchargements.'), 'good');
    } catch (err) {
      ui().toast(err.message, 'bad');
    }
  }

  /** The fast disk: once the work has begun, it is followed on the page of the disks. */
  async function changeFast(view, ctx, action) {
    const F = window.KinoAdminFast;
    if (action === 'fast-follow') { ctx.go(F.FOLLOW); return; }
    try {
      const begun = await (action === 'fast-on' ? F.turnOn(ui()) : F.turnOff(ui(), state.fast));
      if (begun && ctx.isCurrent()) ctx.go(F.FOLLOW);
    } catch (err) {
      if (ctx.isCurrent()) ui().toast(err.message, 'bad');
    }
  }

  async function saveSeeding(view) {
    const days = Number(view.querySelector('#seeding-days')?.value);
    try {
      const out = await R.saveSettings({ seedingDays: days });
      state.seedingDays = out.seedingDays;
      ui().toast(out.notice || t('Durée de partage enregistrée : elle vaut aussi pour les fichiers déjà partagés.'), out.notice ? 'neutral' : 'good');
      await refresh(view).catch(() => draw(view));
    } catch (err) {
      ui().toast(err.message, 'bad');
    }
  }

  const toggle = (set, id) => { const next = new Set(set); if (!next.delete(id)) next.add(id); return next; };
  /** Ticks these lines, or unticks them when they all were. */
  function tickAll(list) {
    const all = list.every((d) => state.chosen.has(d.id));
    const ids = new Set(list.map((d) => d.id));
    state.chosen = all ? new Set([...state.chosen].filter((id) => !ids.has(id))) : new Set([...state.chosen, ...ids]);
  }
  function sortBy(key) {
    const figures = ['progress', 'size', 'speed', 'upSpeed', 'ratio'];
    state.dir = state.sort === key ? -state.dir : figures.includes(key) ? -1 : 1;   // figures: the biggest first
    state.sort = key;
  }
  /** Opens the details, or closes them. Opened from a keyboard or a remote, they take it; closed, the line gets it back. */
  function openLine(view, id, byKey) {
    const was = state.open;
    state.open = was === id ? null : id;
    draw(view, ['list', 'detail']);
    if (state.open && byKey) view.querySelector('.dl-detail button')?.focus({ preventScroll: true });
    if (!state.open) control(view, 'open', was)?.focus({ preventScroll: true });
  }

  const LINE = ['pause', 'resume', 'top', 'reannounce', 'change-source', 'remove'];
  const GLOBAL = ['pause-all', 'resume-all', 'clear-shared'];

  function onList(view, el, byKey) {
    const { dl: what, ref } = el.dataset;
    if (LINE.includes(what)) return act(view, ref, what);
    if (GLOBAL.includes(what)) return actGlobal(view, what);
    if (what === 'open' || what === 'more' || what === 'close') return openLine(view, ref, byKey);
    if (what === 'pause-group' || what === 'resume-group') return actMany(view, inGroup(ref), what.replace('-group', ''));
    if (what.endsWith('-chosen')) return actMany(view, chosen(), what.replace('-chosen', ''));
    if (what === 'filter') state.filter = ref;
    if (what === 'sort') sortBy(ref);
    if (what === 'fold') state.closed = toggle(state.closed, ref);
    if (what === 'check') state.chosen = toggle(state.chosen, ref);
    if (what === 'check-group') tickAll(inGroup(ref));
    if (what === 'check-all') tickAll(shown());
    if (what === 'check-none') state.chosen = new Set();
    draw(view, ['bar', 'list']);
  }

  function onClick(view, ctx, e) {
    const el = e.target.closest('[data-dl]');
    if (el?.dataset.dl === 'speed') return askSpeed(view, ctx);
    if (el) return onList(view, el, e.detail === 0);
    const row = e.target.closest('[data-row]');
    if (row) return onList(view, row.querySelector('[data-col="name"]'), false);
    const action = e.target.closest('[data-adm-action]')?.dataset.admAction;
    if (action === 'save-seeding') return saveSeeding(view);
    if (action === 'save-limits') return saveLimits(view);
    if (action?.startsWith('fast-')) return changeFast(view, ctx, action);
  }

  function keepFresh(view, ctx) {
    const timer = setInterval(() => {
      if (!ctx.isCurrent()) { clearInterval(timer); return; }
      if (document.hidden || state.busy.size || state.globalBusy || document.querySelector('.adm-dialog[open], dialog[open]')) return;
      refresh(view).catch(() => {});
    }, REFRESH_MS);
  }

  async function render(view, ctx) {
    const u = ctx.ui;
    view.innerHTML = u.loading(t('Chargement des téléchargements…'));
    if (!(await R.running())) {
      if (ctx.isCurrent()) view.innerHTML = window.KinoAdminOptions.off(u, TITLE, INTRO);
      return;
    }
    try {
      const [out, settings, limits, fast] = await Promise.all([R.downloads.list(), R.settings().catch(() => null), R.downloads.limits().catch(() => null), window.KinoAdminFast.load()]);
      if (!ctx.isCurrent()) return;
      state = {
        items: withSeason(out.items),
        vpn: out.vpn,
        speedMode: out.speedMode ?? null,
        freeGb: out.freeGb ?? settings?.freeGb ?? null,
        fastGb: out.fastGb ?? null,
        busy: new Set(),
        globalBusy: false,
        seedingDays: Number.isInteger(settings?.seedingDays) ? settings.seedingDays : null,
        limits,
        fast,
        filter: 'all', query: '', sort: 'state', dir: 1, open: null, chosen: new Set(),
        closed: new Set(L.entries(out.items).filter((e) => e.items && e.done).map((e) => e.key)),   // all finished: folded at first
      };
    } catch (err) {
      if (ctx.isCurrent()) view.innerHTML = u.error({ message: err.message, kind: 'requests' });
      return;
    }
    view.innerHTML = '';
    draw(view);
    view.addEventListener('click', (e) => onClick(view, ctx, e));
    view.addEventListener('input', (e) => {
      if (!e.target.matches('.dl-search')) return;
      state.query = e.target.value;
      draw(view, ['list']);
    });
    view.addEventListener('change', (e) => {
      const limited = view.querySelector(`[data-dl-limit="${e.target.id}"]`);
      if (limited) { limited.hidden = !e.target.checked; return; }
      if (!e.target.matches('.dl-order')) return;
      sortBy(e.target.value);
      draw(view, ['list']);
    });
    view.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !state.open) return;
      e.preventDefault();
      e.stopPropagation();
      openLine(view, state.open, true);
    });
    keepFresh(view, ctx);
  }

  window.KinoAdmin.register({ id: 'downloads', group: 'Gestion', label: t('Téléchargements'), order: 18, icon: ICON, render });
})();
