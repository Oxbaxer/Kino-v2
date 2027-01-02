// Kino admin: section "federation": links this Kino to others. Turned on here (an option of the updater, like downloads), then everything goes
// through the federation service (/federation-api/, services/federation/server.mjs).
// Pages: #/admin/federation, …/nom, …/creer, …/rejoindre, …/<federation's id>.
// API: window.KinoAdminFederation = the pure part, for the tests.
(function (root) {
  'use strict';

  const { t, n } = root.KinoI18n;
  const POLL_MS = 3000;
  const WAIT_MS = 10 * 60_000;
  const READY_TRIES = 20;

  /* ---------- Pure part (gestion/tests/admin-federation.test.mjs) ---------- */

  /** The state of a federation in a few words: { text, tone }. */
  function stateOf(g) {
    if (g.state === 'waiting') return { text: t('En attente d’une réponse'), tone: 'warn' };
    if (g.state === 'closed') return { text: t('Fermée par son créateur'), tone: 'neutral' };
    if (g.state === 'out') return { text: t('Ton Kino n’en fait plus partie'), tone: 'bad' };
    if (g.paused) return { text: t('Partage coupé'), tone: 'warn' };
    return g.libraries.length ? { text: t('Tu partages'), tone: 'good' } : { text: t('Tu ne partages rien'), tone: 'neutral' };
  }

  /** How a member is doing, as far as this Kino knows. */
  function memberState(m, now = Date.now()) {
    if (m.me) return { text: t('Ton Kino'), tone: 'good' };
    if (m.blocked) return { text: t('Bloqué'), tone: 'bad' };
    if (!m.host) return { text: t('Peut regarder, pas prêter'), tone: 'neutral' };
    if (m.silent) return { text: t('Ne répond pas'), tone: 'warn' };
    if (m.seen && now - m.seen < 30 * 60_000) return { text: t('Joignable'), tone: 'good' };
    return { text: t('Pas encore vérifié'), tone: 'neutral' };
  }

  /** How many titles a member lends us, in words. */
  const received = (m) => (m.me || !m.titles ? '' : n(m.titles, '{n} titre prêté', '{n} titres prêtés'));

  /** What is lent, in words. */
  function lent(g, libraries) {
    const names = (libraries || []).filter((l) => g.libraries.includes(l.id)).map((l) => l.name);
    return names.length ? names.join(', ') : t('rien pour l’instant');
  }

  const pure = { stateOf, memberState, lent, received };
  root.KinoAdminFederation = pure;
  if (typeof document === 'undefined') return;

  const ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2.6"/><circle cx="5" cy="18" r="2.6"/><circle cx="19" cy="18" r="2.6"/><path d="M10.7 7.3 6.3 15.7M13.3 7.3l4.4 8.4M7.6 18h8.8"/></svg>';
  const HOME = '#/admin/federation';

  async function api(path = '', method = 'GET', body = undefined) {
    let json = null;
    try {
      const res = await fetch(`/federation-api/federation${path}`, {
        method, headers: { 'X-Kino-Token': root.KinoServer.current()?.token || '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      json = await res.json();
    } catch { json = null; }
    if (json?.ok) return json.data;
    throw Object.assign(new Error(json?.error ? root.KinoI18n.heard(json.error) : t('Le service de la fédération ne répond pas. Réessaie dans un instant.')), { silent: !json });
  }

  const both = (...buttons) => `<div class="adm-actions">${buttons.join('')}</div>`;
  const goTo = (href, label, primary = false) => `<a class="btn adm-btn ${primary ? 'adm-btn--primary' : 'adm-btn--ghost'}" href="${href}">${label}</a>`;
  const dateText = (at) => new Intl.DateTimeFormat(root.KinoI18n.locale, { day: 'numeric', month: 'long' }).format(new Date(at));
  const LAW = () => t('Ne partage que ce que tu as le droit de montrer : tes propres films, ou des œuvres libres. Prêter des films protégés à d’autres foyers demande le plus souvent l’accord de leurs ayants droit.');

  /* ---------- What the page shows ---------- */

  const INTRO = () => t('Relie ton Kino à ceux de personnes que tu connais. Chacun garde son serveur et choisit ce qu’il montre.');
  const HOW = () => t('Les titres des autres apparaissent parmi les tiens, avec le nom de leur Kino. Ils se lisent comme les tiens.');

  function offCard(ui) {
    return ui.card({
      title: t('La fédération n’est pas activée'),
      body: `<p>${t('Une fois activée, tu peux créer une fédération ou en rejoindre une avec un lien. Rien n’est partagé tant que tu ne l’as pas choisi.')}</p><p class="adm-hint">${t('Kino ajoute un petit programme. Le serveur ne redémarre pas.')}</p>`,
      footer: ui.button({ label: t('Activer la fédération'), action: 'on', variant: 'primary' }),
    });
  }

  const nameForm = (ui, data) => `<form data-form="name">${ui.card({
    title: t('Le nom de ton Kino'),
    body: ui.field({ id: 'name', label: t('Nom'), value: data.name, placeholder: t('Chez Camille'), hint: t('C’est ainsi que les autres Kino te verront. Évite ton nom de famille.'), required: true, max: 40 }),
    footer: `<button class="btn adm-btn adm-btn--primary" type="submit">${t('Enregistrer')}</button>${data.name ? goTo(HOME, t('Annuler')) : ''}`,
  })}</form>`;

  function libraryChoice(ui, data, chosen = []) {
    if (!data.libraries) {
      return `<p>${ui.badge(t('À régler'), 'warn')} ${t('Kino ne peut pas lire tes médiathèques : il lui manque la clé du serveur, ou le serveur redémarre.')}</p><p>${goTo('#/admin/keys', t('Ouvrir Clés et services'))}</p>`;
    }
    if (!data.libraries.length) return `<p>${t('Tu n’as pas encore de médiathèque.')}</p>`;
    return data.libraries.map((l) => ui.toggle({ id: `lib-${l.id}`, label: l.name, checked: chosen.includes(l.id) })).join('') + `<p class="adm-hint">${LAW()}</p>`;
  }

  function groupCard(ui, data, g) {
    const state = stateOf(g);
    const asks = g.waiting.length ? `<p>${ui.badge(n(g.waiting.length, '{n} Kino demande à entrer', '{n} Kino demandent à entrer'), 'warn')}</p>` : '';
    return ui.card({
      title: g.name,
      body: `<p>${ui.badge(state.text, state.tone)}</p>${asks}<p>${g.members.length ? n(g.members.length, '{n} Kino', '{n} Kino') : ''}</p>${g.state === 'in' ? `<p class="adm-hint">${t('Partagé : {list}', { list: ui.esc(lent(g, data.libraries)) })}</p>` : ''}`,
      footer: goTo(`${HOME}/${g.id}`, t('Ouvrir'), g.waiting.length > 0),
    });
  }

  function homePage(ui, data) {
    const reach = data.address
      ? `<p class="adm-hint">${ui.esc(data.address)}</p>`
      : `<p>${ui.badge(t('Pas joignable depuis Internet'), 'warn')} ${t('Tu peux rejoindre une fédération, mais pas en créer une ni prêter tes titres.')}</p>`;
    const blocked = data.blocked.length ? ui.card({
      title: t('Kino bloqués'),
      body: ui.table({ columns: [{ label: t('Kino') }, { label: t('Signature') }, { label: t('Actions') }], rows: data.blocked.map((b) => [ui.esc(b.name || '?'), `<span class="adm-mono">${ui.esc(b.short)}</span>`, ui.button({ label: t('Débloquer'), action: `unblock:${b.id}` })]) }),
    }) : '';
    return ui.header({ title: t('Fédération'), intro: INTRO(), actions: data.groups.length ? ui.button({ label: t('Vérifier'), action: 'check' }) : '' })
      + `<p class="adm-hint">${HOW()}</p>`
      + data.groups.map((g) => groupCard(ui, data, g)).join('')
      + peopleCard(ui, data)
      + ui.card({
        title: data.groups.length ? t('Une autre fédération') : t('Commencer'),
        body: `<p>${t('Tu as reçu un lien ? Rejoins la fédération. Sinon, crée la tienne et envoie un lien.')}</p>`,
        footer: goTo(`${HOME}/rejoindre`, t('Rejoindre avec un lien'), true) + (data.address ? goTo(`${HOME}/creer`, t('Créer une fédération')) : goTo('#/admin/options/remote', t('Activer l’accès extérieur'))),
      })
      + ui.card({
        title: t('Ton Kino'),
        body: `<p><strong>${ui.esc(data.name)}</strong></p>${reach}<p class="adm-hint">${t('Signature : {code}', { code: `<span class="adm-mono">${ui.esc(data.short)}</span>` })}</p>`,
        footer: goTo(`${HOME}/nom`, t('Changer le nom')),
      }) + blocked + ui.card({
        title: t('Ne plus utiliser la fédération'),
        body: `<p>${t('Le programme s’arrête et plus aucun autre Kino ne peut joindre le tien. Tes fédérations sont gardées pour la prochaine fois.')}</p>`,
        footer: ui.button({ label: t('Désactiver'), action: 'off', variant: 'danger' }),
      });
  }

  /** Who sees the titles of the others: administrators always, the other accounts one by one. */
  function peopleCard(ui, data) {
    if (!data.people || !data.groups.some((g) => g.state === 'in')) return '';
    const others = data.people.filter((p) => !p.admin);
    return `<form data-form="people">${ui.card({
      title: t('Qui voit les titres des autres ?'), intro: t('Les administrateurs les voient toujours. Ouvre-les aux autres comptes un par un ; leur limite d’âge s’applique.'),
      body: others.length ? others.map((p) => ui.toggle({ id: `user-${p.id}`, label: p.name, checked: p.on })).join('') + `<p class="adm-hint">${t('Pour un compte avec une limite d’âge, un titre dont l’âge est inconnu reste caché.')}</p>` : `<p>${t('Il n’y a pas d’autre compte pour l’instant.')}</p>`,
      footer: others.length ? `<button class="btn adm-btn adm-btn--primary" type="submit">${t('Enregistrer')}</button>` : '',
    })}</form>`;
  }

  const createPage = (ui, data) => `${ui.header({ title: t('Créer une fédération'), intro: t('Ton Kino en sera responsable : lui seul invite, accepte et exclut.') })}<form data-form="create">${ui.card({
    title: t('Son nom'), body: ui.field({ id: 'name', label: t('Nom'), placeholder: t('La famille'), required: true, max: 40 }),
  })}${ui.card({ title: t('Ce que tu partages'), intro: t('Tu peux ne rien cocher, et changer à tout moment.'), body: libraryChoice(ui, data) })}
    <div class="adm-actions"><button class="btn adm-btn adm-btn--primary" type="submit">${t('Créer')}</button>${goTo(HOME, t('Annuler'))}</div></form>`;

  function joinPage(ui, data, found, link) {
    const head = ui.header({ title: t('Rejoindre une fédération'), intro: t('Colle le lien que l’on t’a envoyé. Ne colle que celui d’une personne que tu connais.') });
    if (!found) {
      return `${head}<form data-form="look">${ui.card({ title: t('Le lien'), body: ui.field({ id: 'link', label: t('Lien reçu'), value: link, placeholder: 'https://…/#/federation/…', required: true }), footer: `<button class="btn adm-btn adm-btn--primary" type="submit">${t('Voir')}</button>${goTo(HOME, t('Annuler'))}` })}</form>`;
    }
    return `${head}<form data-form="join">${ui.card({
      title: found.name,
      body: `<p>${t('Créée par {name} ({host}).', { name: `<strong>${ui.esc(found.steward)}</strong>`, host: ui.esc(found.host) })} ${n(found.members, '{n} Kino en fait partie.', '{n} Kino en font partie.')}</p>
        <p class="adm-hint">${t('Signature : {code}', { code: `<span class="adm-mono">${ui.esc(found.short)}</span>` })} ${t('Un doute ? Demande à cette personne de te lire la signature affichée sur sa page Fédération.')}</p>
        ${found.one ? '' : `<p>${t('Ta demande devra être acceptée.')}</p>`}<p class="adm-hint">${t('Les membres verront le nom et l’adresse de ton Kino. Ils ne voient pas qui l’utilise.')}</p>`,
    })}${ui.card({ title: t('Ce que tu partages'), intro: t('Tu peux ne rien cocher, et changer à tout moment.'), body: libraryChoice(ui, data) })}
      <div class="adm-actions"><button class="btn adm-btn adm-btn--primary" type="submit">${found.one ? t('Rejoindre') : t('Demander à entrer')}</button>${goTo(HOME, t('Annuler'))}</div></form>`;
  }

  function membersCard(ui, g) {
    const rows = g.members.map((m) => {
      const state = memberState(m);
      const acts = m.me ? '' : both(g.mine ? ui.button({ label: t('Exclure'), action: `exclude:${m.id}`, variant: 'danger' }) : '',
        m.blocked ? ui.button({ label: t('Débloquer'), action: `unblock:${m.id}` }) : ui.button({ label: t('Bloquer'), action: `block:${m.id}` }));
      return [`<div><strong>${ui.esc(m.name)}</strong>${m.steward ? ` ${ui.badge(t('Responsable'))}` : ''}<br><span class="adm-hint">${ui.esc(m.host || t('sans adresse'))} · <span class="adm-mono">${ui.esc(m.short)}</span></span></div>`, `${ui.badge(state.text, state.tone)}${received(m) ? `<br><span class="adm-hint">${received(m)}</span>` : ''}`, acts];
    });
    return ui.card({
      title: t('Membres'), body: ui.table({ columns: [{ label: t('Kino') }, { label: t('État') }, { label: t('Actions') }], rows }),
      footer: ui.button({ label: t('Vérifier'), action: 'check' }),
    });
  }

  /** What the others play from here: which Kino, never who. */
  const playingHTML = (ui, g) => (g.playing.length ? `<ul class="adm-list">${g.playing.map((p) => `<li><strong>${ui.esc(p.title)}</strong>${p.episode ? ` · ${t('S{s} É{e}', { s: p.episode[0], e: p.episode[1] })}` : ''} — ${ui.esc(p.kino)}${p.converts ? ` ${ui.badge(t('Converti'))}` : ''}</li>`).join('')}</ul>` : `<p class="adm-hint">${t('Personne.')}</p>`);

  function groupPage(ui, data, g) {
    const state = stateOf(g);
    const head = ui.header({ title: g.name, intro: '', actions: goTo(HOME, t('Retour')) }) + `<p>${ui.badge(state.text, state.tone)}</p>`;
    const go = ui.card({
      title: g.mine && g.state === 'in' ? t('Fermer la fédération') : t('Quitter'),
      body: `<p>${g.state !== 'in' ? t('Elle disparaîtra de ta liste.') : g.mine ? t('Elle se ferme pour tous ses membres, tout de suite.') : t('Plus rien n’est partagé, tout de suite, dans les deux sens.')}</p>`,
      footer: ui.button({ label: g.state !== 'in' ? t('Retirer de la liste') : g.mine ? t('Fermer la fédération') : t('Quitter la fédération'), action: 'leave', variant: 'danger' }),
    });
    if (g.state !== 'in') return head + (g.state === 'waiting' ? ui.card({ title: t('Ta demande est envoyée'), body: `<p>${t('La personne qui a créé la fédération doit l’accepter. Cette page se met à jour toute seule.')}</p>` }) : '') + go;
    const waiting = g.waiting.length ? ui.card({
      title: t('Demandes d’entrée'),
      body: ui.table({ columns: [{ label: t('Kino') }, { label: t('Signature') }, { label: t('Actions') }], rows: g.waiting.map((w) => [`<div><strong>${ui.esc(w.name)}</strong><br><span class="adm-hint">${ui.esc(w.host || t('sans adresse'))}</span></div>`, `<span class="adm-mono">${ui.esc(w.short)}</span>`, both(ui.button({ label: t('Accepter'), action: `accept:${w.id}`, variant: 'primary' }), ui.button({ label: t('Refuser'), action: `refuse:${w.id}` }))]) }),
    }) : '';
    const share = `<form data-form="share">${ui.card({
      title: t('Ce que tu partages'), intro: g.paused ? t('Coupé : pour l’instant, personne n’a accès à rien chez toi.') : t('Seules les médiathèques cochées sont accessibles aux membres.'),
      body: libraryChoice(ui, data, g.libraries),
      footer: `<button class="btn adm-btn adm-btn--primary" type="submit">${t('Enregistrer')}</button>${ui.button({ label: g.paused ? t('Reprendre le partage') : t('Couper tout de suite'), action: g.paused ? 'resume' : 'pause', variant: g.paused ? 'primary' : 'danger' })}`,
    })}</form>`;
    const { most, each, rate, convert } = g.lend;
    const choice = (id, label, values, value, text, hint) => ui.select({ id, label, hint, value: String(value), options: [...new Set([...values, value])].sort((a, b) => (a || 1e9) - (b || 1e9)).map((v) => ({ value: String(v), label: v ? text(v) : t('Sans limite') })) });
    const films = (v) => n(v, '{n} film', '{n} films');
    const limits = `<form data-form="lend">${ui.card({
      title: t('Jusqu’où tu prêtes'), intro: t('Regarder chez toi utilise ta connexion à Internet et ton ordinateur. Ces limites gardent de la place pour ta maison.'),
      body: choice('most', t('Films en même temps, pour toute la fédération'), [1, 2, 3, 5, 10, 0], most, films)
        + choice('each', t('Dont, pour un même Kino'), [1, 2, 3, 5, 0], each, films)
        + choice('rate', t('Débit le plus élevé pour un film'), [4, 8, 12, 20, 40, 80, 0], rate, (v) => t('{n} Mbit/s', { n: v }), t('Un film plus lourd est converti, si tu le permets. En Full HD, compte 8 à 12 Mbit/s.'))
        + ui.toggle({ id: 'convert', label: t('Convertir la vidéo quand il le faut'), hint: t('C’est le travail le plus lourd. Sur un petit NAS, désactive-le : les films que l’autre écran ne lit pas tels quels seront refusés.'), checked: convert }),
      footer: `<button class="btn adm-btn adm-btn--primary" type="submit">${t('Enregistrer')}</button>`,
    })}</form>${ui.card({ title: t('Regardé chez toi en ce moment'), body: `<div data-playing>${playingHTML(ui, g)}</div>` })}`;
    const invites = g.mine ? ui.card({
      title: t('Inviter'), intro: t('Un lien marche 7 jours. Envoie-le seulement à la personne concernée.'),
      body: g.invites.length ? ui.table({ columns: [{ label: t('Lien') }, { label: t('Jusqu’au') }, { label: t('Actions') }], rows: g.invites.map((i) => [i.one ? t('Pour un seul Kino, qui entre tout de suite') : `${t('Pour plusieurs Kino, que tu acceptes un par un')}${i.uses ? ` (${n(i.uses, '{n} demande', '{n} demandes')})` : ''}`, ui.esc(dateText(i.until)), both(i.link ? ui.button({ label: t('Copier le lien'), action: `copy:${i.id}`, variant: 'primary' }) : '', ui.button({ label: t('Annuler'), action: `cancel:${i.id}` }))]) }) : '',
      footer: ui.button({ label: t('Lien pour un seul Kino'), action: 'invite-one', variant: g.invites.length ? 'ghost' : 'primary' }) + ui.button({ label: t('Lien pour plusieurs'), action: 'invite-many' }),
    }) : '';
    return head + waiting + membersCard(ui, g) + share + limits + invites + go;
  }

  /* ---------- The page ---------- */

  async function render(host, ctx) {
    const { ui } = ctx;
    host.innerHTML = '<div class="adm-federation"></div>';
    const view = host.firstElementChild;
    let data = null;
    let found = null;
    let link = '';
    let busy = false;
    const paint = (html) => { if (ctx.isCurrent()) view.innerHTML = html; };
    const working = (text) => paint(ui.card({ title: t('Un instant…'), body: `<p role="status">${ui.esc(text)}</p>` }));
    const group = () => data?.groups.find((g) => g.id === ctx.arg);
    const chosen = (values, mark = 'lib-') => Object.keys(values).filter((k) => k.startsWith(mark) && values[k]).map((k) => k.slice(mark.length));
    const at = (path = '') => `/groups/${ctx.arg}${path}`;

    function show() {
      if (!data.name || ctx.arg === 'nom') return paint(ui.header({ title: t('Fédération'), intro: INTRO() }) + nameForm(ui, data));
      if (ctx.arg === 'creer' && data.address) return paint(createPage(ui, data));
      if (ctx.arg === 'rejoindre') return paint(joinPage(ui, data, found, link));
      return paint(group() ? groupPage(ui, data, group()) : homePage(ui, data));
    }

    async function refresh() {
      paint(ui.loading());
      const options = await root.KinoAdminOptions.call('/update-api/options').catch(() => null);
      if (!ctx.isCurrent()) return;
      const head = ui.header({ title: t('Fédération'), intro: INTRO() });
      if (options && !options.federation) { paint(head + ui.empty({ title: t('Pas disponible ici'), text: t('Mets Kino à jour pour utiliser la fédération.') })); return; }
      if (options && !options.federation.on) { data = null; paint(head + offCard(ui)); return; }
      try { data = await api(); } catch (err) { paint(head + ui.error(err)); return; }
      show();
    }

    /** Turns the option on or off, and follows the job to its end. */
    async function turn(on) {
      working(on ? t('Kino démarre la fédération…') : t('Kino arrête la fédération…'));
      await root.KinoAdminOptions.call('/update-api/options/federation', 'POST', { on });
      const until = Date.now() + WAIT_MS;
      for (;;) {
        await new Promise((resolve) => { setTimeout(resolve, POLL_MS); });
        if (!ctx.isCurrent()) return;
        const now = await root.KinoAdminOptions.call('/update-api/options').catch(() => null);
        if (now?.run.state === 'failed') throw new Error(root.KinoAdminOptions.UNDONE[now.run.reason] || t('Une erreur est survenue.'));
        if (now && now.run.state !== 'running') break;
        if (Date.now() > until) throw new Error(t('C’est plus long que prévu. Regarde État du serveur, puis réessaie.'));
      }
      for (let i = 0; on && i < READY_TRIES && ctx.isCurrent(); i += 1) {
        if (await api().then(() => true, (err) => !err.silent)) break;
        await new Promise((resolve) => { setTimeout(resolve, POLL_MS / 2); });
      }
      ui.toast(on ? t('La fédération est activée.') : t('C’est désactivé.'), 'good');
      await refresh();
    }

    const ask = async (question, work, said) => {
      if (!await ui.confirm(question) || !ctx.isCurrent()) return;
      data = await work();
      if (said) ui.toast(said, 'good');
      show();
    };
    const does = async (work, said) => { data = await work(); if (said) ui.toast(said, 'good'); show(); };
    const nameOf = (id) => [...(group()?.members || []), ...(data.blocked || [])].find((m) => m.id === id)?.name || '?';

    const ACTIONS = {
      on: () => turn(true),
      off: async () => {
        const ok = await ui.confirm({ title: t('Désactiver la fédération ?'), text: t('Plus aucun autre Kino ne pourra joindre le tien. Tes fédérations sont gardées pour la prochaine fois.'), confirmLabel: t('Désactiver'), danger: true });
        if (ok && ctx.isCurrent()) await turn(false);
      },
      check: async (_, btn) => { btn.disabled = true; btn.textContent = t('Vérification…'); await does(() => api('/check', 'POST', {})); },
      pause: () => does(() => api(at(), 'PUT', { paused: true }), t('C’est coupé.')),
      resume: () => does(() => api(at(), 'PUT', { paused: false }), t('Le partage a repris.')),
      'invite-one': () => does(() => api(at('/invites'), 'POST', { one: true }), t('Le lien est prêt : copie-le.')),
      'invite-many': () => does(() => api(at('/invites'), 'POST', { one: false }), t('Le lien est prêt : copie-le.')),
      copy: (id) => ui.copyText(group().invites.find((i) => i.id === id).link, t('Lien copié.')),
      cancel: (id) => does(() => api(at(`/invites/${id}`), 'DELETE'), t('Ce lien ne marche plus.')),
      accept: (id) => does(() => api(at(`/members/${id}/accept`), 'POST', {}), t('C’est accepté.')),
      refuse: (id) => does(() => api(at(`/members/${id}/refuse`), 'POST', {})),
      exclude: (id) => ask({ title: t('Exclure {name} ?', { name: nameOf(id) }), text: t('Ce Kino sort de la fédération. Les autres membres l’apprennent tout de suite, ou dans les dix minutes s’ils étaient injoignables.'), confirmLabel: t('Exclure'), danger: true }, () => api(at(`/members/${id}/exclude`), 'POST', {})),
      block: (id) => ask({ title: t('Bloquer {name} ?', { name: nameOf(id) }), text: t('Ton Kino ne lui répondra plus, dans aucune fédération. Les autres membres ne sont pas concernés.'), confirmLabel: t('Bloquer'), danger: true }, () => api(`/blocked/${id}`, 'PUT', { on: true })),
      unblock: (id) => does(() => api(`/blocked/${id}`, 'PUT', { on: false })),
      leave: async () => {
        const g = group();
        const live = g.state === 'in';
        const ok = !live || await ui.confirm({ title: g.mine ? t('Fermer « {name} » ?', { name: g.name }) : t('Quitter « {name} » ?', { name: g.name }), text: g.mine ? t('Elle se ferme pour tous ses membres. Il faudra de nouveaux liens pour recommencer.') : t('Il faudra un nouveau lien pour revenir.'), confirmLabel: g.mine ? t('Fermer') : t('Quitter'), danger: true });
        if (!ok || !ctx.isCurrent()) return;
        data = await api(at(), 'DELETE');
        ctx.go(HOME);
      },
    };

    const FORMS = {
      name: async (values) => { data = await api('/name', 'PUT', { name: values.name }); if (ctx.arg === 'nom') ctx.go(HOME); else show(); },
      create: async (values) => { const made = await api('/groups', 'POST', { name: values.name, libraries: chosen(values) }); ctx.go(`${HOME}/${made.made}`); },
      look: async (values) => { link = values.link; found = await api('/look', 'POST', { link }); show(); },
      join: async (values) => { const made = await api('/join', 'POST', { link, libraries: chosen(values) }); ui.toast(found.one ? t('Ton Kino fait partie de la fédération.') : t('Ta demande est envoyée.'), 'good'); ctx.go(`${HOME}/${made.made}`); },
      people: (values) => does(() => api('/people', 'PUT', { people: chosen(values, 'user-') }), t('C’est enregistré.')),
      lend: (values) => does(() => api(at(), 'PUT', { lend: { most: Number(values.most), each: Number(values.each), rate: Number(values.rate), convert: Boolean(values.convert) } }), t('C’est enregistré.')),
      share: (values) => does(() => api(at(), 'PUT', { libraries: chosen(values) }), t('C’est enregistré.')),
    };

    /** One thing at a time. A form that fails keeps what was typed. */
    async function act(work, form) {
      if (busy) return;
      busy = true;
      try { await work(); } catch (err) {
        if (ctx.isCurrent()) { ui.toast(err.message || t('Une erreur est survenue.'), 'bad'); if (!form) await refresh(); }
      } finally { busy = false; }
    }

    view.addEventListener('submit', (e) => { e.preventDefault(); const values = ui.formValues(e.target); act(() => FORMS[e.target.dataset.form](values), true); });
    view.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-adm-action]');
      const [name, id] = (btn?.dataset.admAction || '').split(':');
      if (ACTIONS[name]) act(() => ACTIONS[name](id, btn));
    });
    await refresh();
    // Someone waiting, here or at the other end: looked at again from time to time, never while something is being chosen.
    const timer = setInterval(async () => {
      if (!ctx.isCurrent()) { clearInterval(timer); return; }
      if (busy || document.hidden || !group()) return;
      const waits = group().state === 'waiting' || group().invites.length;
      if (!waits && !view.querySelector('[data-playing]')) return;
      const before = JSON.stringify([group().state, group().waiting, group().members.map((m) => m.id)]);
      const next = await api().catch(() => null);
      if (!next || busy || !ctx.isCurrent()) return;
      const g = next.groups.find((x) => x.id === ctx.arg);
      if (waits && g && JSON.stringify([g.state, g.waiting, g.members.map((m) => m.id)]) !== before) { data = next; show(); return; }
      const now = view.querySelector('[data-playing]');
      if (g && now) now.innerHTML = playingHTML(ui, g);
    }, 15_000);
  }

  root.KinoAdmin.register({ id: 'federation', group: 'Serveur', label: t('Fédération'), order: 17, icon: ICON, render });
})(typeof window !== 'undefined' ? window : globalThis);
