// Kino admin: a folder of the computer Kino runs on, chosen from Médiathèques instead of written in .env. The updater service
// (/update-api/folders, services/updater/folders.mjs) shows the disks and gives the folder to the server, which starts again;
// then its films or series join the library of that kind, made when there is none. Page: #/admin/libraries/dossier.
// API: window.KinoAdminFolders = { folderHTML, load, mount, pick, fillLibraries, + the pure part, for the tests }.
(function (root) {
  'use strict';

  const { t } = root.KinoI18n;
  const API = '/update-api/folders';
  const POLL_MS = 3000;   // the services accept 30 calls a minute
  const WAIT_MS = 5 * 60_000;
  const KINDS = [['movies', t('Films')], ['tvshows', t('Séries')]];
  const kindLabel = (kind) => KINDS.find(([k]) => k === kind)?.[1] || '';

  const KIND_NAME = { movies: 'Films', tvshows: 'Séries' };   // part of the names of the server's libraries: data, stays French
  const SEP = ' — ';
  // Categories offered, by name and by the folder names that suggest them. Their libraries: « Animés — Films », « Animés — Séries »,
  // like the ones of the requests' categories (categories.js), so both meet.
  const CATEGORIES = [
    ['Animés', t('Animés'), /^(anim[ée]s?|mangas?|japanim\S*)$/i],
    ['Dessins animés', t('Dessins animés'), /^(dessins? anim[ée]s?|cartoons?)$/i],
    ['Documentaires', t('Documentaires'), /^(docs?|documentaires?|documentar(y|ies))$/i],
    ['Concerts et spectacles', t('Concerts et spectacles'), /^(concerts?|spectacles?|concerts et spectacles)$/i],
  ];
  const categoryLabel = (name) => CATEGORIES.find(([n]) => n === name)?.[1] || name;
  /** Category names the libraries already have. */
  const categoriesOf = (libs) => [...new Set(libs.map((l) => String(l.Name)).filter((n) => n.includes(SEP)).map((n) => n.split(SEP)[0]))];

  /** The category a folder's name suggests: one the libraries already have, a known one, or '' (ordinary films and series). */
  function guessCategory(folder, libs = []) {
    const name = String(folder).trim();
    return categoriesOf(libs).find((c) => c.toLowerCase() === name.toLowerCase()) || CATEGORIES.find(([, , rx]) => rx.test(name))?.[0] || '';
  }

  /** A category typed by hand, as a library's name accepts it. */
  const cleanCategory = (typed) => String(typed || '').replace(/[<>:"/\\|?*—]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

  /** The name of the library of a kind of title, in a category or not. */
  const libraryName = (kind, category) => (category ? `${category}${SEP}${KIND_NAME[kind]}` : kindLabel(kind));

  /** The library a kind of title joins: its category's, or « Films » / « Séries », else the first ordinary one of that kind, else null. */
  function libraryFor(libs, kind, category = '') {
    const same = libs.filter((l) => l.CollectionType === kind);
    const named = same.find((l) => l.Name === libraryName(kind, category));
    return named || (category ? null : same.find((l) => !String(l.Name).includes(SEP) && !guessCategory(l.Name)) || null);
  }

  /** A name for a new library that none has yet. */
  function freeName(libs, base) {
    const used = new Set(libs.map((l) => String(l.Name).toLowerCase()));
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i += 1) name = `${base} ${i}`;
    return name;
  }

  const inside = (path, target) => path === target || path.startsWith(`${target}/`);
  /** A path as the computer writes it: C:\\Films on Windows. */
  const shown = (path) => (/^[A-Z]:/i.test(path) ? path.replace(/\//g, '\\') : path);

  /** A library's folder as the owner knows it: { path, from }, from 'yours' (added in Kino), 'main' (Kino's own folder), 'kino' (kept by the server) or ''. */
  function originOf(path, given) {
    if (/^(\/config|%AppDataPath%)(\/|$)/.test(path)) return { path: '', from: 'kino' };
    const folder = (given?.folders || []).find((f) => inside(path, f.target));
    if (folder) return { path: shown(folder.path.replace(/\/$/, '') + path.slice(folder.target.length)), from: 'yours' };
    if (given?.main && inside(path, '/media')) return { path: shown(given.main.replace(/\/$/, '') + path.slice('/media'.length)), from: 'main' };
    return { path, from: '' };
  }

  /** A library's folders, the owner's first. */
  const sortedFolders = (paths, given) => [...paths].sort((a, b) => Number(originOf(b, given).from === 'yours') - Number(originOf(a, given).from === 'yours'));

  /** The libraries' folders that are inside one given folder: [{ name, path }]. */
  const usesOf = (libs, target) => libs.flatMap((l) => (l.Locations || []).filter((p) => inside(p, target)).map((path) => ({ name: l.Name, path })));

  /**
   * What to ask about a chosen folder: its « Films » and « Séries » folders when it has some, else the folder itself.
   * `sub` is the part to add to the folder's path inside Kino. The folder's own name gives the category (« Manga » with « Films »).
   */
  function rowsOf(folder, names, guessKind, libs = []) {
    const category = guessCategory(folder, libs);
    const known = names.map((name) => ({ name, sub: `/${name}`, kind: guessKind(name), category })).filter((r) => r.kind);
    return known.length ? known : [{ name: folder, sub: '', kind: guessKind(folder), category }];
  }

  /** What the libraries say about a folder already added, as rows to change: { name, sub, kind, category, library }. */
  function rowsInUse(libs, target) {
    return usesOf(libs, target).map(({ name, path }) => {
      const lib = libs.find((l) => l.Name === name);
      const sub = path.slice(target.length);
      return { name: sub.slice(1), sub, library: name, kind: KIND_NAME[lib.CollectionType] ? lib.CollectionType : '', category: name.includes(SEP) ? name.split(SEP)[0] : '' };
    });
  }

  const pure = { rowsInUse, categoriesOf, cleanCategory, guessCategory, libraryFor, libraryName, freeName, usesOf, rowsOf, originOf, sortedFolders, titlesIn };
  if (typeof document === 'undefined') { root.KinoAdminFolders = pure; return; }

  const FROM = { yours: ['good', t('Ajouté par toi')], main: ['neutral', t('Dossier de Kino')], kino: ['neutral', t('Géré par Kino')] };
  /** One folder of a library: where it is on the computer, and a badge that says who put it there. */
  function folderHTML(ui, path, given) {
    const o = originOf(path, given);
    const note = o.from === 'main' ? t('Les téléchargements arrivent ici.') : o.from === 'kino' ? t('Rien à y ranger toi-même.') : '';
    return `${o.path ? `<strong>${ui.esc(o.path)}</strong> ` : ''}${o.from ? ui.badge(FROM[o.from][1], FROM[o.from][0]) : ''}${note ? ` <span class="adm-muted">${note}</span>` : ''}`;
  }

  const OTHER = '…';   // never a category's name: « Autre… » asks for one
  const REASONS = {
    copy: t('Kino n’a pas pu enregistrer ce dossier dans son installation. Rien n’a changé.'),
    start: t('Le serveur n’a pas pu démarrer avec ce dossier : Kino a remis les réglages d’avant.'),
  };

  /** One call to the updater: its data; an Error with `silent` when it is away (not installed, or the server is starting). */
  async function call(path = '', method = 'GET', body = undefined) {
    let json = null;
    try {
      const res = await fetch(API + path, {
        method,
        headers: { 'X-Kino-Token': root.KinoServer.current()?.token || '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      json = await res.json();
    } catch { json = null; }
    if (json?.ok) return json.data;
    throw Object.assign(new Error(json?.error ? root.KinoI18n.heard(json.error) : t('Le service de mise à jour ne répond pas. Réessaie dans un instant.')), { silent: !json });
  }

  /** The folders given now, or null when this installation cannot do it (older one, laboratory, v2 beside v1). */
  const load = () => call().catch(() => null);

  const look = (path) => call(`/look?path=${encodeURIComponent(path)}`);
  const lastName = (path) => path.split('/').filter(Boolean).pop() || path;

  function pick(ui, title = t('Où sont tes films ?'), hint = t('Ce sont les dossiers de l’ordinateur où Kino est installé. Ouvre celui où sont rangés tes films ou tes séries, puis choisis-le.')) {
    return ui.pickFolder({
      title,
      source: {
        hint,
        placeholder: 'D:/Films',
        clean: (typed) => typed.replace(/\\/g, '/').replace(/^"|"$/g, ''),
        async list(path) {
          const data = await look(path);
          return { up: data.up, add: data.add, entries: data.entries.map((e) => ({ Name: e.name, Path: e.path })) };
        },
      },
    });
  }

  /** Waits for the server to be back with its new folders. */
  async function applied(ctx) {
    const until = Date.now() + WAIT_MS;
    while (ctx.isCurrent() && Date.now() < until) {
      await new Promise((resolve) => { setTimeout(resolve, POLL_MS); });
      // Away while it starts again: asked once more in a moment.
      const now = await call().catch(() => null);
      if (!now || now.run.state === 'running') continue;
      if (now.run.state === 'failed') throw new Error(REASONS[now.run.reason] || t('Le dossier n’a pas pu être relié. Réessaie dans un instant.'));
      if (await ctx.api('/Library/VirtualFolders').catch(() => null)) return;
    }
    if (ctx.isCurrent()) throw new Error(t('Le serveur met trop de temps à revenir. Regarde État du serveur, puis réessaie.'));
  }

  /** Puts the chosen folders in the libraries; the name of the library of each. */
  async function fillLibraries(ctx, target, rows, refreshLibrary = true) {
    const names = [];
    for (const row of rows) {
      const libs = (await ctx.api('/Library/VirtualFolders')) || [];
      const path = target + row.sub;
      const lib = libraryFor(libs, row.kind, row.category);
      if (!lib) {
        const name = freeName(libs, libraryName(row.kind, row.category));
        await root.KinoAdminLibraries.createForCategory(ctx, { name, type: row.kind, path });
        names.push(name);
      } else {
        if (!(lib.Locations || []).includes(path)) {
          await ctx.api('/Library/VirtualFolders/Paths', { method: 'POST', query: { refreshLibrary }, body: { Name: lib.Name, PathInfo: { Path: path } } });
        }
        names.push(lib.Name);
      }
    }
    return names;
  }

  /** Moves the folders whose kind or category changed to their new library; a category's library left without any folder goes. */
  async function moveRows(ctx, target, before, after) {
    const changed = after.filter((r, i) => r.kind && (r.kind !== before[i].kind || r.category !== before[i].category));
    const names = await fillLibraries(ctx, target, changed, false);
    for (const row of changed) {
      if (names[changed.indexOf(row)] === row.library) continue;
      await ctx.api('/Library/VirtualFolders/Paths', { method: 'DELETE', query: { name: row.library, path: target + row.sub, refreshLibrary: false } });
    }
    const libs = (await ctx.api('/Library/VirtualFolders')) || [];
    for (const lib of libs.filter((l) => changed.some((r) => r.library === l.Name) && l.Name.includes(SEP) && !(l.Locations || []).length)) {
      await ctx.api('/Library/VirtualFolders', { method: 'DELETE', query: { name: lib.Name, refreshLibrary: false } });
    }
    if (changed.length) await ctx.api('/Library/Refresh', { method: 'POST' });
    return names;
  }

  /** A few titles a lost folder held, as the libraries remember them: « Film » or « Films », nobody can tell by the name alone. */
  function titlesIn(items, name) {
    return items.filter((i) => String(i.Path || '').startsWith(`/dossiers/${name}/`)).slice(0, 3).map((i) => i.Name);
  }
  const hadText = (f) => (f.titles?.length ? t('on y trouvait : {titles}', { titles: f.titles.join(', ') }) : '');

  /** The folders the libraries wait for since a backup from another computer: each asked for by its name there. */
  function lostCard(ui, lost) {
    if (!lost.length) return '';
    return ui.card({
      title: t('Dossiers à retrouver'),
      intro: t('Tes médiathèques viennent d’une sauvegarde. Montre à Kino où sont leurs dossiers sur cet appareil : ce que chacun a vu est gardé.'),
      body: `<ul class="adm-lib-folders adm-computer-folders">${lost.map((f, i) => `<li><strong>${ui.esc(f.name)}</strong>
        <span class="adm-muted">${ui.esc([t('Pour : {names}', { names: f.libraries.join(', ') }), hadText(f)].filter(Boolean).join(' · '))}</span>
        <span class="adm-actions" data-lost="${i}">${ui.button({ label: t('Montrer où il est'), action: 'folder-find', variant: 'primary' })}</span></li>`).join('')}</ul>`,
    });
  }

  function listCard(ui, given, libs) {
    const main = given.main ? `<li><strong>${ui.esc(shown(given.main))}</strong> <span class="adm-muted">${t('Dossier principal de Kino')}</span></li>` : '';
    const rows = given.folders.map((f, i) => {
      const uses = [...new Set(usesOf(libs, f.target).map((u) => u.name))];
      return `<li><strong>${ui.esc(shown(f.path))}</strong>
        <span class="adm-muted">${uses.length ? ui.esc(t('Dans : {names}', { names: uses.join(', ') })) : t('Pas encore dans une médiathèque')}</span>
        <span class="adm-actions" data-i="${i}">${uses.length ? ui.button({ label: t('Changer la catégorie'), action: 'folder-edit' }) : ui.button({ label: t('Dire ce qu’il contient'), action: 'folder-use', variant: 'primary' })}${ui.button({ label: t('Retirer'), action: 'folder-remove', variant: 'danger' })}</span></li>`;
    }).join('');
    return ui.card({ title: t('Dossiers que Kino voit'), body: `<ul class="adm-lib-folders adm-computer-folders">${main}${rows}</ul>` }) + downloadsCard(ui, given);
  }

  /** Whether finished downloads may be filed in the owner's own folders: their choice, off until they say yes. */
  function downloadsCard(ui, given) {
    if (!given.downloads || !given.folders.length) return '';
    return ui.card({
      title: t('Ranger les téléchargements dans tes dossiers'),
      body: `<p>${given.write ? t('Autorisé : au moment de valider une demande, tu choisis dans lequel de tes dossiers elle va.') : t('Pour l’instant, les téléchargements arrivent dans le dossier principal de Kino. Autorise-les, et tu choisiras un de tes dossiers au moment de valider une demande.')}</p>`,
      footer: given.write ? ui.button({ label: t('Ne plus autoriser'), action: 'folder-close' }) : ui.button({ label: t('Autoriser'), action: 'folder-open', variant: 'primary' }),
    });
  }

  /** « Catégorie »: ordinary, the known ones, those the libraries have, the one just typed, and « Autre… ». */
  function categorySelect(ui, row, i, libs) {
    const names = [...new Set([...CATEGORIES.map(([n]) => n), ...categoriesOf(libs), row.category].filter(Boolean))];
    return ui.select({ id: `folder-category-${i}`, label: t('Catégorie'), value: row.category,
      options: [{ value: '', label: t('Ordinaire') }, ...names.map((n) => ({ value: n, label: categoryLabel(n) })), { value: OTHER, label: t('Autre…') }] });
  }

  function askCard(ui, path, rows, libs, editing, write) {
    const several = !editing && (rows.length > 1 || rows[0].sub);
    const lines = rows.map((r, i) => `<li role="group" aria-label="${ui.esc(r.name || lastName(path))}"><strong>${ui.esc(r.name || lastName(path))}</strong><div class="filters">${
      [...KINDS, ...(several ? [['', t('Ne pas ajouter')]] : [])].map(([kind, label]) => `<button type="button" class="filter" data-row="${i}" data-kind="${kind}" aria-pressed="${r.kind === kind && (several || Boolean(kind))}">${label}</button>`).join('')}</div>${categorySelect(ui, r, i, libs)}</li>`).join('');
    return ui.card({
      title: editing ? t('Changer la catégorie') : several ? t('Que contient chaque dossier ?') : t('Que contient ce dossier ?'),
      intro: path,
      body: `<ul class="setup-folders">${lines}</ul>${several ? `<p class="adm-hint">${t('Kino a reconnu ces dossiers d’après leur nom. Pour un autre, choisis-le directement.')}</p>` : ''}
        <p class="adm-hint">${t('Une catégorie a sa propre médiathèque, et son filtre dans les pages Films et Séries.')}</p>
        <p class="adm-hint">${editing ? t('Tes titres changent de médiathèque en quelques minutes. Une personne limitée à certaines médiathèques doit recevoir l’accès à la nouvelle, dans Utilisateurs.') : `${t('Kino redémarre pour voir ce dossier : une lecture en cours s’arrête, et tout revient en une minute environ.')} ${write ? t('Les téléchargements pourront y être rangés, comme dans tes autres dossiers.') : t('Tes fichiers ne sont jamais modifiés.')}`}</p>`,
      footer: ui.button({ label: editing ? t('Enregistrer') : t('Ajouter à Kino'), action: editing ? 'folder-save' : 'folder-add', variant: 'primary' }) + ui.button({ label: t('Annuler'), action: 'folder-cancel' }),
    });
  }

  async function mount(view, ctx) {
    const { ui } = ctx;
    let given = null;
    let libs = [];
    let asked = null;
    let lost = [];
    let busy = false;
    const paint = (html) => { if (ctx.isCurrent()) view.innerHTML = html; };
    const heading = () => ui.header({ title: t('Dossiers de cet ordinateur'), intro: t('Montre à Kino où sont tes films et tes séries : il les ajoute tout seul à tes médiathèques.') });
    const back = () => ui.button({ label: t('Retour aux médiathèques'), action: 'folder-back' });

    async function refresh() {
      paint(ui.loading(t('Lecture des dossiers…')));
      [given, libs] = await Promise.all([load(), ctx.api('/Library/VirtualFolders').then((l) => l || []).catch(() => [])]);
      if (!ctx.isCurrent()) return;
      if (!given) {
        paint(heading() + ui.empty({ title: t('Pas disponible ici'), text: t('Cette installation ne peut pas ajouter de dossier depuis cette page. Mets Kino à jour, ou suis le guide d’installation.') }) + back());
        return;
      }
      if (given.run.state === 'running') {
        working(t('Une mise à jour est en cours. Cette page continue toute seule après.'));
        await applied(ctx).catch(() => {});
        if (ctx.isCurrent()) await refresh();
        return;
      }
      asked = null;
      lost = root.KinoHealthChecks.lostFolders(libs, given);
      if (lost.length) {
        const items = (await ctx.api('/Items', { query: { recursive: true, includeItemTypes: 'Movie,Series', fields: 'Path', limit: 3000, enableImages: false } }).catch(() => null))?.Items || [];
        if (!ctx.isCurrent()) return;
        lost = lost.map((f) => ({ ...f, titles: titlesIn(items, f.name) }));
      }
      paint(heading() + lostCard(ui, lost) + listCard(ui, given, libs) + `<div class="adm-actions">${ui.button({ label: t('Choisir un dossier'), action: 'folder-pick', variant: 'primary' })}${back()}</div>`);
    }
    const working = (text) => paint(`${heading()}${ui.card({ title: t('Un instant…'), body: `<p role="status">${ui.esc(text)}</p><p class="adm-hint">${t('Garde cette page ouverte.')}</p>` })}`);

    async function ask(path) {
      paint(ui.loading(t('Lecture du dossier…')));
      await root.KinoLive.script('setup');
      const { entries } = await look(path);
      asked = { path, rows: rowsOf(lastName(path), entries.map((e) => e.name), root.KinoSetup.guessKind, libs) };
      showAsk();
    }
    function showAsk() {
      paint(heading() + askCard(ui, asked.path, asked.rows, libs, Boolean(asked.before), given.write));
      ready();
    }
    const setRow = (i, change) => { asked = { ...asked, rows: asked.rows.map((r, j) => (j === i ? { ...r, ...change } : r)) }; };
    const ready = () => { const add = view.querySelector('[data-adm-action="folder-add"], [data-adm-action="folder-save"]'); if (add) add.disabled = !asked.rows.some((r) => r.kind); };

    async function add() {
      const rows = asked.rows.filter((r) => r.kind);
      working(t('Kino relie ton dossier et redémarre…'));
      const answer = await call('', 'POST', { path: asked.path });
      if (!answer.seen) await applied(ctx);
      if (!ctx.isCurrent()) return;
      working(t('Kino ajoute tes titres…'));
      const names = await fillLibraries(ctx, answer.seen || answer.target, rows);
      ui.toast(t('C’est fait : tes titres arrivent dans {names} d’ici quelques minutes.', { names: [...new Set(names)].map((x) => `« ${x} »`).join(', ') }), 'good');
      await refresh();
    }

    /** One of the libraries' own folders, wherever it is now: given under the name they know, so nothing else changes. */
    async function find(folder) {
      const { name } = folder;
      const had = hadText(folder);
      const path = await pick(ui, t('Où est « {name} » ?', { name }), `${t('Choisis le dossier qui contient les mêmes titres qu’avant, même s’il a changé de nom ou de disque.')}${had ? ` (${had})` : ''}`);
      if (!path || !ctx.isCurrent()) return;
      const ok = await ui.confirm({ title: t('C’est bien ce dossier ?'), text: t('« {name} » sera lu dans {path}. Kino redémarre : une lecture en cours s’arrête, et tout revient en une minute environ.', { name, path: shown(path) }), confirmLabel: t('Oui, c’est lui') });
      if (!ok || !ctx.isCurrent()) return;
      working(t('Kino relie ton dossier et redémarre…'));
      await call('', 'POST', { path, name });
      await applied(ctx);
      await ctx.api('/Library/Refresh', { method: 'POST' }).catch(() => null);
      ui.toast(t('Dossier retrouvé.'), 'good');
      await refresh();
    }

    function edit(folder) {
      const rows = rowsInUse(libs, folder.target);
      asked = { path: folder.path, target: folder.target, rows, before: rows };
      showAsk();
    }

    async function save() {
      const { target, before, rows } = asked;
      working(t('Kino change tes titres de catégorie…'));
      const names = await moveRows(ctx, target, before, rows);
      if (names.length) ui.toast(t('C’est fait : tes titres arrivent dans {names} d’ici quelques minutes.', { names: [...new Set(names)].map((x) => `« ${x} »`).join(', ') }), 'good');
      await refresh();
    }

    async function allow(write) {
      const ok = await ui.confirm(write ? {
        title: t('Autoriser les téléchargements dans tes dossiers ?'),
        text: t('Kino pourra y ajouter les films et les épisodes que tu télécharges. S’il remplace un fichier par une meilleure version, l’ancien reste 7 jours dans une corbeille, avec les téléchargements. Kino redémarre : une lecture en cours s’arrête.'),
        confirmLabel: t('Autoriser'),
      } : {
        title: t('Ne plus autoriser les téléchargements dans tes dossiers ?'),
        text: t('Les prochains iront dans le dossier principal de Kino. Ceux déjà rangés ne bougent pas. Kino redémarre : une lecture en cours s’arrête.'),
        confirmLabel: t('Ne plus autoriser'),
      });
      if (!ok || !ctx.isCurrent()) return;
      working(t('Kino change cette autorisation et redémarre…'));
      await call('', 'PUT', { write });
      await applied(ctx);
      ui.toast(write ? t('C’est fait : tu choisis le dossier au moment de valider une demande.') : t('C’est fait : les téléchargements vont dans le dossier principal de Kino.'), 'good');
      await refresh();
    }

    async function remove(folder) {
      const ok = await ui.confirm({
        title: t('Retirer « {path} » de Kino ?', { path: folder.path }),
        text: t('Ses titres disparaîtront de Kino. Tes fichiers restent sur le disque. Kino redémarre : une lecture en cours s’arrête.'),
        confirmLabel: t('Retirer'), danger: true,
      });
      if (!ok || !ctx.isCurrent()) return;
      working(t('Kino retire ce dossier et redémarre…'));
      await call(`/${encodeURIComponent(folder.name)}`, 'DELETE');
      await applied(ctx);
      for (const use of usesOf(libs, folder.target)) {
        await ctx.api('/Library/VirtualFolders/Paths', { method: 'DELETE', query: { name: use.name, path: use.path, refreshLibrary: true } });
      }
      ui.toast(t('Dossier retiré. Tes fichiers n’ont pas été touchés.'), 'good');
      await refresh();
    }

    /** One thing at a time; a failure is said, then the page shows how things really are. */
    async function act(work) {
      if (busy) return;
      busy = true;
      try { await work(); } catch (err) {
        if (ctx.isCurrent()) { ui.toast(err.message || t('Une erreur est survenue.'), 'bad'); await refresh(); }
      } finally { busy = false; }
    }

    view.addEventListener('click', (e) => {
      const choice = e.target.closest('[data-row]');
      if (choice && asked) {
        const i = Number(choice.dataset.row);
        setRow(i, { kind: choice.dataset.kind });
        choice.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === choice)));
        ready();
        return;
      }
      const btn = e.target.closest('[data-adm-action]');
      const folder = given?.folders[btn?.closest('[data-i]')?.dataset.i];
      const actions = {
        'folder-back': () => ctx.go('#/admin/libraries'),
        'folder-cancel': () => act(refresh),
        'folder-pick': () => act(async () => { const path = await pick(ui); if (path && ctx.isCurrent()) await ask(path); }),
        'folder-find': () => act(() => find(lost[btn.closest('[data-lost]').dataset.lost])),
        'folder-use': () => act(() => ask(folder.path)),
        'folder-edit': () => act(async () => edit(folder)),
        'folder-save': () => act(save),
        'folder-remove': () => act(() => remove(folder)),
        'folder-add': () => act(add),
        'folder-open': () => act(() => allow(true)),
        'folder-close': () => act(() => allow(false)),
      };
      actions[btn?.dataset.admAction]?.();
    });
    view.addEventListener('change', async (e) => {
      const i = /^folder-category-(\d+)$/.exec(e.target.id)?.[1];
      if (i === undefined || !asked) return;
      if (e.target.value !== OTHER) { setRow(Number(i), { category: e.target.value }); return; }
      const typed = cleanCategory(await ui.prompt({ title: t('Nouvelle catégorie'), label: t('Son nom (Courts métrages, Théâtre…)') }));
      if (!ctx.isCurrent() || !asked) return;
      if (typed) setRow(Number(i), { category: typed });
      showAsk();
      view.querySelector(`#folder-category-${i}`)?.focus();
    });
    await refresh();
  }

  root.KinoAdminFolders = { ...pure, folderHTML, load, mount, pick, fillLibraries };
})(typeof window !== 'undefined' ? window : globalThis);
