// Kino admin: section "options": the optional parts of Kino turned on here instead of in installation/.env: requests and downloads
// (their folder, their VPN, the TMDb key), the address on the Internet, the NVIDIA card, the Intel chip. The updater service does the work
// (/update-api/options, services/updater/options.mjs): it never sends a key back, and undoes what fails.
// Pages: #/admin/options, #/admin/options/downloads, #/admin/options/remote.
// API: window.KinoAdminOptions = { off, + the pure part, for the tests }.
(function (root) {
  'use strict';

  const { t } = root.KinoI18n;
  const POLL_MS = 3000;   // the services accept 30 calls a minute
  const WAIT_MS = 30 * 60_000;   // the first start downloads the programs: long on a slow connection
  const FOLDERS_WAIT = 30;

  // As the updater checks them (services/updater/options.mjs, PROVIDERS and COUNTRIES).
  const PROVIDERS = {
    nordvpn: { name: 'NordVPN', openvpn: true },
    protonvpn: { name: 'Proton VPN', openvpn: true },
    mullvad: { name: 'Mullvad', address: true },
    surfshark: { name: 'Surfshark', address: true, openvpn: true },
  };
  const COUNTRIES = [
    ['France', t('France')], ['Belgium', t('Belgique')], ['Switzerland', t('Suisse')], ['Luxembourg', t('Luxembourg')], ['Germany', t('Allemagne')],
    ['Netherlands', t('Pays-Bas')], ['Spain', t('Espagne')], ['Italy', t('Italie')], ['United Kingdom', t('Royaume-Uni')], ['Sweden', t('Suède')], ['Canada', t('Canada')],
  ];

  /** The fields a VPN asks for: NordVPN's token gives Kino everything; the others give a key, or a login for OpenVPN. */
  function vpnFields(provider, openvpn) {
    if (provider === 'nordvpn') return ['token'];
    if (openvpn && PROVIDERS[provider].openvpn) return ['user', 'password'];
    return PROVIDERS[provider].address ? ['key', 'address'] : ['key'];
  }

  /** Whether a library already looks inside Kino's main folder: moving it would empty that library. */
  const usesMain = (libs) => libs.some((l) => (l.Locations || []).some((p) => /^\/media(\/|$)/.test(p)));

  /** The network settings a visit from outside needs: who passes them on, and what « at home » is. null: already there. */
  function networkFor(config) {
    const proxies = config.KnownProxies || [];
    const home = config.LocalNetworkSubnets || [];
    if (proxies.includes('kino-web') && home.length) return null;
    return { ...config, KnownProxies: [...new Set([...proxies, 'kino-web'])], LocalNetworkSubnets: home.length ? home : ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'] };
  }

  /** The server's conversion settings for the chip found (services/updater/chip.mjs): what it reads is read by it, nothing else. */
  function chipEncoding(encoding, chip) {
    return {
      ...encoding, HardwareAccelerationType: chip.type, EnableTonemapping: Boolean(chip.hdr), VaapiDevice: chip.device, QsvDevice: chip.device,
      HardwareDecodingCodecs: chip.codecs.filter((c) => !c.endsWith('10')),
      EnableDecodingColorDepth10Hevc: chip.codecs.includes('hevc10'), EnableDecodingColorDepth10Vp9: chip.codecs.includes('vp910'),
      EnableIntelLowPowerH264HwEncoder: chip.lowPower, EnableIntelLowPowerHevcHwEncoder: chip.lowPower,
    };
  }

  /**
   * The same for an NVIDIA card. It must be told to adapt HDR colours (without it they come out washed out) and to read the
   * films too, or the processor still does. AV1 is not added: only recent cards read it.
   */
  function cardEncoding(encoding) {
    return {
      ...encoding, HardwareAccelerationType: 'nvenc', EnableTonemapping: true,
      HardwareDecodingCodecs: [...new Set([...(encoding.HardwareDecodingCodecs || []), 'h264', 'hevc', 'mpeg2video', 'vc1', 'vp9'])],
      EnableDecodingColorDepth10Hevc: true, EnableDecodingColorDepth10Vp9: true,
    };
  }

  const pure = { PROVIDERS, COUNTRIES, vpnFields, usesMain, networkFor, chipEncoding, cardEncoding };
  if (typeof document === 'undefined') { root.KinoAdminOptions = pure; return; }

  const ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="6" rx="3"/><circle cx="17.5" cy="8" r="1"/><rect x="3" y="14" width="18" height="6" rx="3"/><circle cx="6.5" cy="17" r="1"/></svg>';
  const STEPS = {
    prepare: t('Préparation…'),
    chip: t('Kino essaie la puce graphique sur une petite vidéo…'),
    files: t('Kino enregistre tes réglages…'),
    move: t('Kino copie les téléchargements dans leur nouveau dossier : cela peut être long s’il y en a beaucoup. Tu peux fermer cette page et suivre la copie dans Médiathèques › Changer de disque.'),
    finish: t('Dernières vérifications : les téléchargements sont en pause quelques minutes…'),
    pull: t('Téléchargement des programmes : quelques minutes la première fois…'),
    vpn: t('Connexion au VPN (deux minutes au plus)…'),
    start: t('Démarrage…'),
  };
  const UNDONE = {
    copy: t('Kino n’a pas pu enregistrer ces réglages. Rien n’a changé.'),
    pull: t('Les programmes n’ont pas pu être téléchargés (connexion coupée ?). Rien n’a changé : réessaie plus tard.'),
    room: t('Il n’y a pas assez de place dans ce dossier pour les téléchargements déjà là. Rien n’a changé.'),

    nokey: t('Aucun VPN n’est enregistré : remplis la partie VPN. Rien n’a changé.'),
    vpn: t('Le VPN ne se connecte pas. Vérifie ce que tu as copié et ton abonnement, ou essaie OpenVPN. Kino a remis les réglages d’avant.'),
    ports: t('Un autre programme de cet ordinateur occupe déjà la porte 80 ou 443. Arrête-le, puis réessaie. Kino a remis les réglages d’avant.'),
    gpu: t('Docker n’a pas trouvé de carte NVIDIA utilisable : vérifie son pilote. Kino a remis les réglages d’avant.'),
    chip: t('Kino n’a trouvé aucune puce graphique qui sache convertir ici. C’est normal avec Docker sur Windows ou Mac, et certains NAS ne la laissent pas utiliser. Rien n’a changé.'),
    start: t('Un programme n’a pas pu démarrer. Kino a remis les réglages d’avant.'),
    prepare: t('Kino n’a pas pu commencer (Docker ne répond pas ?). Réessaie dans un instant.'),
  };
  const link = (href, label) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;

  /** One call to a Kino service: its data; an Error with `silent` when nothing answers. */
  async function call(url, method = 'GET', body = undefined) {
    let json = null;
    try {
      const res = await fetch(url, {
        method,
        headers: { 'X-Kino-Token': root.KinoServer.current()?.token || '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      json = await res.json();
    } catch { json = null; }
    if (json?.ok) return root.KinoI18n.heardIn(json.data);
    throw Object.assign(new Error(json?.error ? root.KinoI18n.heard(json.error) : t('Le service de mise à jour ne répond pas. Réessaie dans un instant.')), { silent: !json });
  }
  const load = () => call('/update-api/options');

  /** What the pages of requests and downloads show while that option is off, or not finished. */
  function off(ui, title, intro, running = false) {
    if (running) {
      return ui.header({ title, intro }) + ui.card({
        title: t('Il manque la clé TMDb'),
        body: `<p>${t('Les téléchargements marchent, mais Kino a besoin de cette clé gratuite pour chercher les films et les séries demandés.')}</p>`,
        footer: `<a class="btn adm-btn adm-btn--primary" href="#/admin/options/downloads">${t('Ajouter la clé TMDb')}</a>`,
      });
    }
    return ui.header({ title, intro }) + ui.card({
      title: t('Les téléchargements ne sont pas activés'),
      body: `<p>${t('Kino peut chercher et télécharger les titres demandés, à travers un VPN. Tout s’active depuis cette page, sans ouvrir de fichier.')}</p>
        <p class="adm-hint">${t('Tu les avais déjà activés ? Ils sont seulement arrêtés : une copie vers un autre disque est peut-être en cours (Médiathèques, Changer de disque). Sinon, redémarre l’ordinateur de Kino.')}</p>`,
      footer: `<a class="btn adm-btn adm-btn--primary" href="#/admin/options/downloads">${t('Activer les téléchargements')}</a>`,
    });
  }

  // ---------- The three options ----------

  const row = (name, value) => `<li><strong>${name}</strong> <span>${value}</span></li>`;
  const goTo = (href, label, primary = false) => `<a class="btn adm-btn ${primary ? 'adm-btn--primary' : 'adm-btn--ghost'}" href="${href}">${label}</a>`;

  function downloadsCard(ui, s) {
    const { on, vpn } = s.downloads;
    if (!on) {
      return ui.card({
        title: t('Demandes et téléchargements'),
        body: `<p>${ui.badge(t('Pas activé'))}</p><p>${t('Tes proches demandent un film ou une série, tu valides, et Kino le télécharge et le range. Il faut un abonnement VPN et une clé TMDb gratuite.')}</p>`,
        footer: goTo('#/admin/options/downloads', t('Activer les téléchargements'), true),
      });
    }
    const connected = vpn?.state === 'healthy';
    const place = COUNTRIES.find(([id]) => id === vpn?.country)?.[1] || vpn?.country || '';
    const vpnText = `${ui.esc([PROVIDERS[vpn?.provider]?.name || vpn?.provider, place].filter(Boolean).join(', '))} ${connected ? ui.badge(t('Connecté'), 'good') : ui.badge(t('Pas connecté : rien ne se télécharge'), 'bad')}`;
    const sites = !s.tmdb ? ui.badge(t('Clé TMDb manquante'), 'warn') : s.sites === null ? ui.badge(t('Démarrage en cours'), 'neutral') : s.sites ? String(s.sites) : ui.badge(t('Aucun : Kino ne trouvera rien'), 'warn');
    return ui.card({
      title: t('Demandes et téléchargements'),
      body: `<p>${ui.badge(t('Activé'), 'good')}</p><ul class="adm-computer-folders">${row(t('VPN'), vpnText)}${row(t('Dossier principal'), ui.esc(shown(s.media)))}${row(t('Téléchargements en cours et partagés'), ui.esc(shown(s.share)))}${row(t('Sites de téléchargement'), sites)}</ul>`,
      footer: (s.tmdb ? goTo('#/admin/sources', t('Choisir mes sites'), !s.sites) : goTo('#/admin/keys', t('Ajouter la clé TMDb'), true))
        + goTo('#/admin/options/downloads', t('Changer le VPN ou les dossiers')) + ui.button({ label: t('Désactiver'), action: 'off-downloads', variant: 'danger' }),
    });
  }

  function remoteCard(ui, { remote }) {
    const host = `https://${ui.esc(remote.name)}.duckdns.org`;
    return ui.card({
      title: t('Accès depuis l’extérieur'),
      body: remote.on
        ? `<p>${ui.badge(t('Activé'), 'good')}</p><p>${link(host, host)}</p><p class="adm-hint">${t('Essaie cette adresse depuis ton téléphone, Wi-Fi coupé. Ta box doit envoyer les portes 80 et 443 vers cet ordinateur.')}</p>`
        : `<p>${ui.badge(t('Pas activé'))}</p><p>${t('Kino reçoit sa propre adresse sur Internet, avec le cadenas : tes proches regardent de chez eux, et toi en vacances.')}</p>`,
      footer: remote.on ? goTo('#/admin/options/remote', t('Changer l’adresse')) + ui.button({ label: t('Désactiver'), action: 'off-remote', variant: 'danger' })
        : goTo('#/admin/options/remote', t('Activer l’accès extérieur'), true),
    });
  }

  function intelCard(ui, { intel }) {
    if (!intel) return '';   // an updater of before
    return ui.card({
      title: t('Puce graphique Intel'),
      body: `<p>${intel.on ? ui.badge(t('Activé'), 'good') : ui.badge(t('Pas activé'))}</p><p>${t('Beaucoup de NAS et de petits PC ont une puce graphique dans leur processeur Intel : elle convertit les films sans fatiguer l’appareil. Kino l’essaie d’abord, et ne change rien si elle ne marche pas. Avec Docker sur Windows, elle ne peut pas servir.')}</p>`,
      footer: intel.on ? ui.button({ label: t('Désactiver'), action: 'off-intel', variant: 'danger' }) : ui.button({ label: t('Utiliser la puce Intel'), action: 'on-intel', variant: 'primary' }),
    });
  }

  function nvidiaCard(ui, { nvidia, encoding }) {
    const flat = nvidia.on && root.KinoHealthChecks.flatHdr(encoding);
    return ui.card({
      title: t('Carte graphique NVIDIA'),
      body: `<p>${nvidia.on ? ui.badge(t('Activé'), 'good') : ui.badge(t('Pas activé'))}</p><p>${t('Si l’ordinateur de Kino a une carte NVIDIA, elle convertit les films bien plus vite pour les écrans qui en ont besoin.')}</p>${flat ? `<p class="adm-warn">${t('L’image des films HDR est fade : la carte n’adapte pas encore leurs couleurs.')}</p>` : ''}`,
      footer: (flat ? ui.button({ label: t('Corriger l’image'), action: 'fix-hdr', variant: 'primary' }) : '') + (nvidia.on ? ui.button({ label: t('Désactiver'), action: 'off-nvidia', variant: 'danger' }) : ui.button({ label: t('Utiliser la carte NVIDIA'), action: 'on-nvidia', variant: 'primary' })),
    });
  }

  // ---------- The forms ----------

  function vpnForm(ui, form, again) {
    const { provider, openvpn } = form;
    const asked = {
      token: () => `<ol class="adm-steps"><li>${t('Ouvre {link} et connecte-toi.', { link: link('https://my.nordaccount.com', 'my.nordaccount.com') })}</li>
          <li>${t('Clique sur NordVPN, puis sur « Configurer NordVPN manuellement ».')}</li>
          <li>${t('Clique sur « Générer un nouveau jeton », choisis qu’il n’expire pas, copie-le et colle-le ici.')}</li></ol>`
        + ui.field({ id: 'token', label: t('Jeton NordVPN'), type: 'password', hint: t('Kino s’en sert une seule fois, pour demander ta clé à NordVPN. Il ne le garde pas.') }),
      key: () => ui.field({ id: 'key', label: t('Clé privée WireGuard'), type: 'password', hint: t('Sur le site de ton VPN, crée une configuration WireGuard : c’est la ligne « PrivateKey ».') }),
      address: () => ui.field({ id: 'address', label: t('Adresse WireGuard'), placeholder: '10.64.0.2/32', hint: t('Dans la même configuration : la ligne « Address », seulement celle avec des points.') }),
      user: () => ui.field({ id: 'user', label: t('Identifiant OpenVPN'), hint: t('Celui que ton VPN donne pour OpenVPN, pas ton adresse e-mail.') }),
      password: () => ui.field({ id: 'password', label: t('Mot de passe OpenVPN'), type: 'password' }),
    };
    return ui.select({ id: 'provider', label: t('Ton VPN'), value: provider, options: Object.entries(PROVIDERS).map(([value, p]) => ({ value, label: p.name })) })
      + ui.select({ id: 'country', label: t('Pays de connexion'), value: form.country, options: COUNTRIES.map(([value, label]) => ({ value, label })) })
      + vpnFields(provider, openvpn).map((id) => asked[id]()).join('')
      + (again ? `<p class="adm-hint">${t('Laisse vide pour reprendre le VPN déjà enregistré, si tu avais activé les téléchargements avant.')}</p>` : '')
      + (PROVIDERS[provider].openvpn ? ui.toggle({ id: 'openvpn', label: t('Passer par OpenVPN'), hint: t('Plus lent. Seulement si le VPN ne se connecte pas autrement.'), checked: openvpn }) : '');
  }

  const shown = (path) => (/^[A-Z]:/i.test(path || '') ? path.replace(/\//g, '\\') : path || '');
  /** Where the downloads are, or will be with the folder just chosen. */
  const shareText = (s, form) => (form.share ? `${form.share.replace(/\/$/, '')}/Kino-Telechargements`.replace(/(\/Kino-Telechargements)\1$/, '$1') : form.media ? `${form.media.replace(/\/$/, '')}/Telechargements` : s.share);

  function downloadsForm(ui, s, form) {
    const folder = `<p><strong>${ui.esc(shown(form.media || s.media))}</strong></p>${s.locked
      ? `<p class="adm-hint">${t('Tes médiathèques utilisent déjà ce dossier : il ne peut plus changer d’ici. Pour ranger ailleurs, autorise tes propres dossiers dans Médiathèques › Dossiers de cet ordinateur : tu choisiras à chaque demande.')}</p>`
      : `<p class="adm-hint">${t('Kino y crée « Film » et « serie ». Il a le droit d’y écrire, contrairement à tes autres dossiers. Si tes films sont dans « Film » et « serie » d’un même dossier, choisis celui-là.')}</p>${ui.button({ label: t('Choisir un dossier'), action: 'pick-media' })}`}`;
    const share = `<p><strong>${ui.esc(shown(shareText(s, form)))}</strong></p><p class="adm-hint">${t('Les fichiers y restent le temps de se télécharger, puis d’être partagés. Prends un disque avec de la place : un titre partagé y occupe sa place en plus de celle dans ta collection.')}</p>${ui.button({ label: t('Choisir un dossier'), action: 'pick-share' })}`;
    const vpn = form.keep
      ? `<p>${t('Le VPN actuel est gardé.')}</p>${ui.button({ label: t('Changer le VPN'), action: 'change-vpn' })}`
      : vpnForm(ui, form, !s.downloads.on);
    const tmdb = s.tmdb ? '' : ui.card({
      title: t('4. La recherche de titres'),
      body: `<p>${t('Kino cherche les films dans TMDb, une base gratuite. Crée un compte sur {link}, puis Paramètres › API › Créer › Developer, et copie la « Clé d’API ».', { link: link('https://www.themoviedb.org/settings/api', 'themoviedb.org') })}</p>${ui.field({ id: 'tmdb', label: t('Clé TMDb'), type: 'password' })}`,
    });
    return `${ui.header({ title: s.downloads.on ? t('Régler les téléchargements') : t('Activer les téléchargements'), intro: t('Ne télécharge que ce que tu as le droit de télécharger.') })}
      <form data-option="downloads">${ui.card({ title: t('1. Où ranger les titres téléchargés'), body: folder })}
      ${ui.card({ title: t('2. Où garder les téléchargements en cours et partagés'), body: share })}
      ${ui.card({ title: t('3. Ton VPN'), intro: t('Tous les téléchargements passent par lui. S’il se coupe, rien ne se télécharge.'), body: vpn })}${tmdb}
      <p class="adm-hint">${t('Kino essaie d’abord le VPN. S’il change de dossier, il redémarre : une lecture en cours s’arrête.')}</p>
      <div class="adm-actions"><button class="btn adm-btn adm-btn--primary" type="submit">${s.downloads.on ? t('Enregistrer') : t('Activer')}</button>${ui.button({ label: t('Annuler'), action: 'back' })}</div></form>`;
  }

  function remoteForm(ui, s) {
    return `${ui.header({ title: s.remote.on ? t('Changer l’adresse') : t('Activer l’accès extérieur'), intro: t('Chaque compte de Kino doit avoir un mot de passe solide, surtout le tien.') })}
      <form data-option="remote">${ui.card({
        title: t('1. Ton adresse gratuite'),
        body: `<ol class="adm-steps"><li>${t('Ouvre {link} et connecte-toi.', { link: link('https://www.duckdns.org', 'duckdns.org') })}</li><li>${t('Choisis un nom sous « sub domain », puis « add domain ».')}</li><li>${t('Copie le « token » affiché en haut de la page.')}</li></ol>`
          + ui.field({ id: 'name', label: t('Nom choisi'), placeholder: 'monkino', value: s.remote.name, required: true }) + ui.field({ id: 'token', label: t('Jeton DuckDNS (token)'), type: 'password', required: true }),
      })}${ui.card({
        title: t('2. Ta box'),
        body: `<p>${t('Dans les réglages de ta box, crée deux redirections de ports en TCP vers l’ordinateur de Kino : 80 vers 80, et 443 vers 443. Donne-lui aussi une adresse fixe. Le guide montre où, pour chaque box.')}</p>`,
      })}
      <p class="adm-hint">${t('Kino peut redémarrer une fois : une lecture en cours s’arrête.')}</p>
      <div class="adm-actions"><button class="btn adm-btn adm-btn--primary" type="submit">${s.remote.on ? t('Enregistrer') : t('Activer')}</button>${ui.button({ label: t('Annuler'), action: 'back' })}</div></form>`;
  }

  // ---------- The page ----------

  async function render(host, ctx) {
    const { ui } = ctx;
    host.innerHTML = '<div class="adm-options"></div>';
    const view = host.firstElementChild;
    let s = null;
    let form = null;
    let busy = false;
    const paint = (html) => { if (ctx.isCurrent()) view.innerHTML = html; };
    const working = (text) => paint(ui.card({ title: t('Un instant…'), body: `<p role="status">${ui.esc(text)}</p><p class="adm-hint">${t('Garde cette page ouverte.')}</p>` }));
    const home = () => (ctx.arg ? ctx.go('#/admin/options') : refresh());

    async function gather() {
      const options = await load();
      const [keys, libs, encoding, sites] = await Promise.all([
        call('/keys-api/keys').catch(() => null), ctx.api('/Library/VirtualFolders').catch(() => null), ctx.api('/System/Configuration/encoding').catch(() => null), options.downloads.on ? root.KinoRequests.indexers.list().catch(() => null) : null,
      ]);
      const has = (id) => Boolean(keys?.keys.find((k) => k.id === id)?.source);
      const openings = await root.KinoAdminOpenings.gather(ctx);
      return { ...options, encoding, openings, tmdb: has('tmdb'), serverKey: has('kino'), locked: !libs || usesMain(libs), sites: sites ? sites.length : null };
    }

    /** Follows the job until its end; what failed becomes an Error in plain words. */
    async function follow() {
      let until = Date.now() + WAIT_MS;
      while (ctx.isCurrent() && Date.now() < until) {
        await new Promise((resolve) => { setTimeout(resolve, POLL_MS); });
        // Away for a moment while Kino starts again: asked once more.
        const now = await load().catch(() => null);
        if (!now) continue;
        if (now.run.state === 'running') {
          if (['move', 'finish'].includes(now.run.step)) until = Date.now() + WAIT_MS;   // as long as the files take
          working(STEPS[now.run.step] || STEPS.prepare);
          continue;
        }
        if (now.run.state === 'failed') throw new Error(now.run.target === 'move' ? t('Les téléchargements n’ont pas pu être copiés dans ce dossier. Ils sont restés où ils étaient : regarde pourquoi dans Médiathèques › Changer de disque.') : UNDONE[now.run.reason] || t('Kino s’est arrêté avant la fin. Regarde État du serveur, puis réessaie.'));
        if (await ctx.api('/System/Info').catch(() => null)) return now.run;
      }
      if (ctx.isCurrent()) throw new Error(t('Le serveur met trop de temps à revenir. Regarde État du serveur, puis réessaie.'));
      return false;
    }

    async function apply(option, body) {
      working(STEPS.prepare);
      await call(`/update-api/options/${option}`, 'POST', body);
      return follow();
    }

    async function refresh() {
      paint(ui.loading());
      try { s = await gather(); } catch (err) {
        paint(ui.header({ title: t('Options') }) + ui.empty({ title: t('Pas disponible ici'), text: err.silent ? t('Cette installation ne peut pas changer ses options depuis cette page. Mets Kino à jour, ou suis le guide d’installation.') : err.message }));
        return;
      }
      if (!ctx.isCurrent()) return;
      if (s.run.state === 'running') {
        working(t('Une mise à jour est en cours. Cette page continue toute seule après.'));
        await follow().catch((err) => { if (ctx.isCurrent()) ui.toast(err.message, 'bad'); });
        if (ctx.isCurrent()) await refresh();
        return;
      }
      show();
    }

    function show() {
      if (ctx.arg === 'downloads') {
        const { vpn, on } = s.downloads;
        form ??= { media: '', share: '', keep: on, provider: PROVIDERS[vpn?.provider] ? vpn.provider : 'nordvpn', country: COUNTRIES.some(([id]) => id === vpn?.country) ? vpn.country : 'France', openvpn: vpn?.type === 'openvpn' };
        paint(downloadsForm(ui, s, form));
      } else if (ctx.arg === 'remote') paint(remoteForm(ui, s));
      else paint(ui.header({ title: t('Options'), intro: t('Ce que Kino sait faire en plus. Tout s’active et se règle ici, sans ouvrir de fichier.') }) + downloadsCard(ui, s) + remoteCard(ui, s) + nvidiaCard(ui, s) + intelCard(ui, s) + root.KinoAdminOpenings.card(ui, s.openings));
    }

    /** Draws the form again, keeping what was typed. */
    function redraw() {
      const typed = ui.formValues(view);
      show();
      for (const id of ['token', 'key', 'address', 'user', 'password', 'tmdb']) {
        const input = view.querySelector(`#${id}`);
        if (input && typed[id]) input.value = typed[id];
      }
    }

    /** The folders where downloads are filed join the libraries, unless one already sees them. */
    async function fileInLibraries() {
      const kinds = { '/media/Film': 'movies', '/media/serie': 'tvshows' };
      for (let i = 0; i < FOLDERS_WAIT && ctx.isCurrent(); i += 1) {
        const [libs, given] = await Promise.all([ctx.api('/Library/VirtualFolders').catch(() => null), root.KinoAdminFolders.load()]);
        const lost = libs && root.KinoHealthChecks.unseenFolders(libs, given);
        if (lost && !lost.length) return;
        // The programs create these folders as they start: refused until then, tried again.
        const done = lost && await root.KinoAdminFolders.fillLibraries(ctx, '', lost.map((sub) => ({ sub, kind: kinds[sub], category: '' }))).then(() => true, () => false);
        if (done) return;
        await new Promise((resolve) => { setTimeout(resolve, POLL_MS); });
      }
      if (ctx.isCurrent()) ui.toast(t('Les dossiers « Film » et « serie » ne sont pas encore dans une médiathèque : ajoute-les dans Médiathèques.'), 'warn');
    }

    async function saveTmdb(value) {
      const check = await call('/keys-api/keys/tmdb/test', 'POST', { value });
      if (!check.ok) throw new Error(check.message);
      await call('/keys-api/keys/tmdb', 'PUT', { value });
      s = { ...s, tmdb: true };
    }

    async function submitDownloads(values) {
      const vpn = form.keep ? undefined : { provider: form.provider, country: form.country, type: form.openvpn ? 'openvpn' : 'wireguard', ...Object.fromEntries(vpnFields(form.provider, form.openvpn).map((id) => [id, values[id] || ''])) };
      // Left empty: the one .env already has, when downloads were on before.
      const blank = vpn && vpnFields(form.provider, form.openvpn).every((id) => !values[id]);
      if (values.tmdb?.trim()) await saveTmdb(values.tmdb.trim());
      if (!s.serverKey) { await call('/keys-api/keys/kino/create', 'POST', {}); s = { ...s, serverKey: true }; }
      // Only the downloads' folder changes: the VPN and the programs are left alone.
      if (!s.downloads.on || !form.keep || form.media) {
        if (!await apply('downloads', { on: true, vpn: blank ? undefined : vpn, media: form.media || undefined })) return;
        working(t('Kino prépare les dossiers…'));
        await fileInLibraries();
      }
      if (form.share) {
        working(STEPS.prepare);
        await call('/update-api/folders/downloads', 'PUT', { path: form.share });
        if (!await follow()) return;
        ui.toast(t('C’est fait. Les anciens fichiers sont gardés : efface-les dans Médiathèques › Changer de disque.'), 'good');
        ctx.go('#/admin/options');
        return;
      }
      ui.toast(s.downloads.on ? t('Tes réglages sont enregistrés.') : t('Les téléchargements sont activés. Il reste à choisir tes sites.'), 'good');
      ctx.go('#/admin/options');
    }

    async function submitRemote(values) {
      if (!await apply('remote', { on: true, name: values.name, token: values.token })) return;
      const network = networkFor(await ctx.api('/System/Configuration/network'));
      if (network) {
        await ctx.api('/System/Configuration/network', { method: 'POST', body: network });
        await ctx.api('/System/Restart', { method: 'POST' });
        working(t('Le serveur redémarre…'));
        await follow();
      }
      ui.toast(t('Ton adresse est prête. Le cadenas arrive dans les deux minutes.'), 'good');
      ctx.go('#/admin/options');
    }

    async function setNvidia(on) {
      const ok = await ui.confirm({ title: on ? t('Utiliser la carte NVIDIA ?') : t('Ne plus utiliser la carte NVIDIA ?'), text: t('Le serveur redémarre : une lecture en cours s’arrête, et tout revient en une minute environ.'), confirmLabel: on ? t('Activer') : t('Désactiver') });
      if (!ok || !ctx.isCurrent()) return;
      const convert = async (type) => {
        const encoding = await ctx.api('/System/Configuration/encoding');
        if (type === 'none' && encoding.HardwareAccelerationType !== 'nvenc') return;   // the Intel chip, if it took over, stays
        await ctx.api('/System/Configuration/encoding', { method: 'POST', body: type === 'nvenc' ? cardEncoding(encoding) : { ...encoding, HardwareAccelerationType: type } });
      };
      // Off: conversions leave the card before it goes, or they would all fail.
      if (!on) await convert('none');
      if (await apply('nvidia', { on }) && on) await convert('nvenc');
      ui.toast(on ? t('Les films sont maintenant convertis par la carte NVIDIA.') : t('La carte NVIDIA n’est plus utilisée.'), 'good');
      await refresh();
    }

    async function fixHdr() {
      const url = '/System/Configuration/encoding';
      await ctx.api(url, { method: 'POST', body: cardEncoding(await ctx.api(url)) });
      ui.toast(t('C’est corrigé. Quitte le film en cours et relance-le pour retrouver ses couleurs.'), 'good');
      await refresh();
    }

    async function setIntel(on) {
      const ok = await ui.confirm({ title: on ? t('Utiliser la puce graphique Intel ?') : t('Ne plus utiliser la puce graphique Intel ?'), text: t('Le serveur redémarre : une lecture en cours s’arrête, et tout revient en une minute environ.'), confirmLabel: on ? t('Activer') : t('Désactiver') });
      if (!ok || !ctx.isCurrent()) return;
      const url = '/System/Configuration/encoding';
      const encoding = await ctx.api(url);
      // Off: conversions leave the chip before it goes, or they would all fail. Another card in use stays.
      if (!on && ['qsv', 'vaapi'].includes(encoding.HardwareAccelerationType)) await ctx.api(url, { method: 'POST', body: { ...encoding, HardwareAccelerationType: 'none' } });
      const run = await apply('intel', { on });
      if (!run) return;
      if (on) {
        if (!run.chip) throw new Error(UNDONE.chip);
        await ctx.api(url, { method: 'POST', body: chipEncoding(encoding, run.chip) });
      }
      ui.toast(on ? t('Les films sont maintenant convertis par la puce Intel.') : t('La puce Intel n’est plus utilisée.'), 'good');
      await refresh();
    }

    async function setOpenings(on) {
      const ok = await ui.confirm(on
        ? { title: t('Repérer les génériques ?'), text: t('Kino installe l’extension Intro Skipper, puis le serveur redémarre : une lecture en cours s’arrête, et tout revient en une minute environ.'), confirmLabel: t('Activer') }
        : { title: t('Ne plus repérer les génériques ?'), text: t('Kino retire l’extension, puis le serveur redémarre : une lecture en cours s’arrête, et tout revient en une minute environ.'), confirmLabel: t('Désactiver'), danger: true });
      if (!ok || !ctx.isCurrent()) return;
      await root.KinoAdminOpenings[on ? 'turnOn' : 'turnOff'](ctx, working);
      if (ctx.isCurrent()) ui.toast(on ? t('C’est activé. La première recherche commence.') : t('C’est désactivé.'), 'good');
      await refresh();
    }

    async function searchOpenings() {
      await root.KinoAdminOpenings.search(ctx);
      ui.toast(t('La recherche commence.'), 'good');
      await refresh();
    }

    async function turnOff(option) {
      const ok = await ui.confirm(option === 'downloads'
        ? { title: t('Désactiver les téléchargements ?'), text: t('Les programmes s’arrêtent et les demandes disparaissent de l’interface. Tes films, tes demandes et tes réglages sont gardés pour la prochaine fois.'), confirmLabel: t('Désactiver'), danger: true }
        : { title: t('Désactiver l’accès extérieur ?'), text: t('Kino ne répondra plus que chez toi. Pour le remettre, il faudra redonner le jeton DuckDNS.'), confirmLabel: t('Désactiver'), danger: true });
      if (!ok || !ctx.isCurrent()) return;
      if (await apply(option, { on: false })) ui.toast(t('C’est désactivé.'), 'good');
      await refresh();
    }

    async function pickMedia() {
      const path = await root.KinoAdminFolders.pick(ui, t('Où ranger les titres téléchargés ?'), t('Ce sont les dossiers de l’ordinateur où Kino est installé.'));
      if (!path || !ctx.isCurrent()) return;
      form = { ...form, media: path };
      redraw();
    }

    async function pickShare() {
      const path = await root.KinoAdminFolders.pick(ui, t('Où garder les téléchargements ?'), t('Kino y crée son propre dossier, « Kino-Telechargements », et ne touche à rien d’autre.'));
      if (!path || !ctx.isCurrent()) return;
      form = { ...form, share: path };
      redraw();
    }

    /** One thing at a time; after a failure the form comes back as it was filled. */
    async function act(work, retry) {
      if (busy) return;
      busy = true;
      try { await work(); } catch (err) {
        if (ctx.isCurrent()) { ui.toast(err.message || t('Une erreur est survenue.'), 'bad'); if (retry) retry(err); else await refresh(); }
      } finally { busy = false; }
    }

    view.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = ui.formValues(e.target);
      const option = e.target.dataset.option;
      act(() => (option === 'downloads' ? submitDownloads(values) : submitRemote(values)), (err) => {
        show();
        Object.entries(values).forEach(([id, value]) => { const input = view.querySelector(`#${id}`); if (input && input.type !== 'checkbox') input.value = value; });
        view.querySelector('form')?.insertAdjacentHTML('afterbegin', `<p class="form-error" role="alert">${ui.esc(err.message)}</p>`);
        view.querySelector('.form-error')?.scrollIntoView({ block: 'center' });
      });
    });
    view.addEventListener('change', (e) => {
      if (!form || !['provider', 'country', 'openvpn'].includes(e.target.id)) return;
      form = { ...form, [e.target.id]: e.target.type === 'checkbox' ? e.target.checked : e.target.value };
      if (e.target.id === 'country') return;
      redraw();
      view.querySelector(`#${e.target.id}`)?.focus();
    });
    view.addEventListener('click', (e) => {
      const actions = {
        back: home,
        'pick-share': () => act(pickShare, () => {}),
        'pick-media': () => act(pickMedia, () => {}),
        'change-vpn': () => { form = { ...form, keep: false }; redraw(); view.querySelector('#provider')?.focus(); },
        'on-nvidia': () => act(() => setNvidia(true)),
        'fix-hdr': () => act(fixHdr),
        'off-nvidia': () => act(() => setNvidia(false)),
        'on-intel': () => act(() => setIntel(true)),
        'off-intel': () => act(() => setIntel(false)),
        'on-openings': () => act(() => setOpenings(true)),
        'off-openings': () => act(() => setOpenings(false)),
        'search-openings': () => act(searchOpenings),
        'off-downloads': () => act(() => turnOff('downloads')),
        'off-remote': () => act(() => turnOff('remote')),
      };
      actions[e.target.closest('[data-adm-action]')?.dataset.admAction]?.();
    });
    await refresh();
  }

  root.KinoAdminOptions = { ...pure, off, call, UNDONE };
  root.KinoAdmin.register({ id: 'options', group: 'Serveur', label: t('Options'), order: 16, icon: ICON, render });
})(typeof window !== 'undefined' ? window : globalThis);
