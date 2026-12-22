// Kino admin: a folder of the computer Kino runs on, chosen from Médiathèques instead of written in .env. The updater service
// (/update-api/folders, services/updater/folders.mjs) shows the disks and gives the folder to the server, which starts again;
// then its films or series join the library of that kind, made when there is none. Page: #/admin/libraries/dossier.
// API: window.KinoAdminFolders = { load, mount, + the pure part, for the tests }.
(function (root) {
  'use strict';

  const { t } = root.KinoI18n;
  const API = '/update-api/folders';
  const POLL_MS = 2000;
  const WAIT_MS = 5 * 60_000;
  const KINDS = [['movies', t('Films')], ['tvshows', t('Séries')]];
  const kindLabel = (kind) => KINDS.find(([k]) => k === kind)?.[1] || '';

  /** The library a kind of title joins: the one called « Films » / « Séries », else the first of that kind, else null. */
  function libraryFor(libs, kind) {
    const same = libs.filter((l) => l.CollectionType === kind);
    return same.find((l) => l.Name === kindLabel(kind)) || same[0] || null;
  }

  /** A name for a new library that none has yet. */
  function freeName(libs, base) {
    const used = new Set(libs.map((l) => String(l.Name).toLowerCase()));
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i += 1) name = `${base} ${i}`;
    return name;
  }

  const inside = (path, target) => path === target || path.startsWith(`${target}/`);
  /** The libraries' folders that are inside one given folder: [{ name, path }]. */
  const usesOf = (libs, target) => libs.flatMap((l) => (l.Locations || []).filter((p) => inside(p, target)).map((path) => ({ name: l.Name, path })));

  /**
   * What to ask about a chosen folder: its « Films » and « Séries » folders when it has some, else the folder itself.
   * `sub` is the part to add to the folder's path inside Kino.
   */
  function rowsOf(folder, names, guessKind) {
    const known = names.map((name) => ({ name, sub: `/${name}`, kind: guessKind(name) })).filter((r) => r.kind);
    return known.length ? known : [{ name: folder, sub: '', kind: guessKind(folder) }];
  }

  const pure = { libraryFor, freeName, usesOf, rowsOf };
  if (typeof document === 'undefined') { root.KinoAdminFolders = pure; return; }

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

  function pick(ui) {
    return ui.pickFolder({
      title: t('Où sont tes films ?'),
      source: {
        hint: t('Ce sont les dossiers de l’ordinateur où Kino est installé. Ouvre celui où sont rangés tes films ou tes séries, puis choisis-le.'),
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

  /** Puts the chosen folders in the libraries; the names of those libraries. */
  async function fillLibraries(ctx, target, rows) {
    const names = new Set();
    for (const row of rows) {
      const libs = (await ctx.api('/Library/VirtualFolders')) || [];
      const path = target + row.sub;
      const lib = libraryFor(libs, row.kind);
      if (!lib) {
        const name = freeName(libs, kindLabel(row.kind));
        await root.KinoAdminLibraries.createForCategory(ctx, { name, type: row.kind, path });
        names.add(name);
      } else {
        if (!(lib.Locations || []).includes(path)) {
          await ctx.api('/Library/VirtualFolders/Paths', { method: 'POST', query: { refreshLibrary: true }, body: { Name: lib.Name, PathInfo: { Path: path } } });
        }
        names.add(lib.Name);
      }
    }
    return [...names];
  }

  function listCard(ui, given, libs) {
    const main = given.main ? `<li><strong>${ui.esc(given.main)}</strong> <span class="adm-muted">${t('Dossier principal de Kino')}</span></li>` : '';
    const rows = given.folders.map((f, i) => {
      const uses = [...new Set(usesOf(libs, f.target).map((u) => u.name))];
      return `<li><strong>${ui.esc(f.path)}</strong>
        <span class="adm-muted">${uses.length ? ui.esc(t('Dans : {names}', { names: uses.join(', ') })) : t('Pas encore dans une médiathèque')}</span>
        <span class="adm-actions" data-i="${i}">${uses.length ? '' : ui.button({ label: t('Dire ce qu’il contient'), action: 'folder-use', variant: 'primary' })}${ui.button({ label: t('Retirer'), action: 'folder-remove', variant: 'danger' })}</span></li>`;
    }).join('');
    return ui.card({ title: t('Dossiers que Kino voit'), body: `<ul class="adm-lib-folders adm-computer-folders">${main}${rows}</ul>` });
  }

  function askCard(ui, path, rows) {
    const several = rows.length > 1 || rows[0].sub;
    const lines = rows.map((r, i) => `<li role="group" aria-label="${ui.esc(r.name)}"><strong>${ui.esc(r.name)}</strong><div class="filters">${
      [...KINDS, ...(several ? [['', t('Ne pas ajouter')]] : [])].map(([kind, label]) => `<button type="button" class="filter" data-row="${i}" data-kind="${kind}" aria-pressed="${r.kind === kind && (several || Boolean(kind))}">${label}</button>`).join('')}</div></li>`).join('');
    return ui.card({
      title: several ? t('Que contient chaque dossier ?') : t('Que contient ce dossier ?'),
      intro: path,
      body: `<ul class="setup-folders">${lines}</ul>${several ? `<p class="adm-hint">${t('Kino a reconnu ces dossiers d’après leur nom. Pour un autre, choisis-le directement.')}</p>` : ''}
        <p class="adm-hint">${t('Kino redémarre pour voir ce dossier : une lecture en cours s’arrête, et tout revient en une minute environ. Tes fichiers ne sont jamais modifiés.')}</p>`,
      footer: ui.button({ label: t('Ajouter à Kino'), action: 'folder-add', variant: 'primary' }) + ui.button({ label: t('Annuler'), action: 'folder-cancel' }),
    });
  }

  async function mount(view, ctx) {
    const { ui } = ctx;
    let given = null;
    let libs = [];
    let asked = null;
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
      paint(heading() + listCard(ui, given, libs) + `<div class="adm-actions">${ui.button({ label: t('Choisir un dossier'), action: 'folder-pick', variant: 'primary' })}${back()}</div>`);
    }
    const working = (text) => paint(`${heading()}${ui.card({ title: t('Un instant…'), body: `<p role="status">${ui.esc(text)}</p><p class="adm-hint">${t('Garde cette page ouverte.')}</p>` })}`);

    async function ask(path) {
      paint(ui.loading(t('Lecture du dossier…')));
      await root.KinoLive.script('setup');
      const { entries } = await look(path);
      asked = { path, rows: rowsOf(lastName(path), entries.map((e) => e.name), root.KinoSetup.guessKind) };
      paint(heading() + askCard(ui, path, asked.rows));
      ready();
    }
    const ready = () => { const add = view.querySelector('[data-adm-action="folder-add"]'); if (add) add.disabled = !asked.rows.some((r) => r.kind); };

    async function add() {
      const rows = asked.rows.filter((r) => r.kind);
      working(t('Kino relie ton dossier et redémarre…'));
      const answer = await call('', 'POST', { path: asked.path });
      if (!answer.seen) await applied(ctx);
      if (!ctx.isCurrent()) return;
      working(t('Kino ajoute tes titres…'));
      const names = await fillLibraries(ctx, answer.seen || answer.target, rows);
      ui.toast(t('C’est fait : tes titres arrivent dans {names} d’ici quelques minutes.', { names: names.map((x) => `« ${x} »`).join(', ') }), 'good');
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
        asked = { ...asked, rows: asked.rows.map((r, j) => (j === i ? { ...r, kind: choice.dataset.kind } : r)) };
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
        'folder-use': () => act(() => ask(folder.path)),
        'folder-remove': () => act(() => remove(folder)),
        'folder-add': () => act(add),
      };
      actions[btn?.dataset.admAction]?.();
    });
    await refresh();
  }

  root.KinoAdminFolders = { ...pure, load, mount };
})(typeof window !== 'undefined' ? window : globalThis);
