// Kino admin: films, series and downloads moved to another disk of the computer Kino runs on. The updater service copies
// (/update-api/move, services/updater/move.mjs) while Kino keeps running, then uses the new place; the old files stay until the owner
// erases them here. Libraries and what everyone has seen do not change. Page: #/admin/libraries/disque.
// API: window.KinoAdminDisk = { mount, call, + the pure part, for the tests }.
(function (root) {
  'use strict';

  const { t, n } = root.KinoI18n;
  const API = '/update-api/move';
  const POLL_MS = 5000;   // the services accept 30 calls a minute
  const SPEED_MS = 20_000;   // measured this long before saying how much time is left

  /** A path as the computer writes it: C:\\Films on Windows. */
  const shown = (path) => (/^[A-Z]:/i.test(path) ? path.replace(/\//g, '\\') : path);
  /** The folder around one: where « Reprendre » asks for it again. */
  const around = (path) => path.replace(/\/[^/]+\/?$/, '').replace(/^([A-Z]:)?$/i, '$1/');
  const sizeText = (bytes) => (bytes >= 1e9 ? t('{size} Go', { size: new Intl.NumberFormat(root.KinoI18n.locale, { maximumFractionDigits: bytes < 1e10 ? 1 : 0 }).format(bytes / 1e9) })
    : t('{size} Mo', { size: Math.round(bytes / 1e6) }));
  const percent = (p) => (p?.total ? Math.min(100, Math.floor((p.done / p.total) * 100)) : 0);

  /** Roughly how long is left, from a first look { at, done } and the last one; '' while it cannot be said. */
  function timeLeft(first, progress, now) {
    const [ms, bytes] = first && progress ? [now - first.at, progress.done - first.done] : [0, 0];
    if (ms < SPEED_MS || bytes <= 0) return '';
    const minutes = Math.ceil((((progress.total - progress.done) / bytes) * ms) / 60_000);
    if (minutes < 2) return t('Encore une minute environ');
    if (minutes < 60) return t('Encore {n} minutes environ', { n: minutes });
    return t('Encore {h} h {m} environ', { h: Math.floor(minutes / 60), m: String(minutes % 60).padStart(2, '0') });
  }

  const titleOf = (unit) => (unit.what === 'main' ? t('Dossier principal de Kino') : unit.what === 'downloads' ? t('Téléchargements en cours et partagés') : unit.name);

  /** Why a copy stopped, in plain words. */
  function reasonText(run) {
    const file = run.file ? shown(run.file) : '';
    const again = t('Ce qui est déjà copié est gardé : « Reprendre » continue où la copie s’est arrêtée.');
    const say = {
      room: () => t('Il n’y a pas assez de place sur ce disque{detail}. Fais de la place, ou choisis-en un autre.', { detail: run.room ? t(' : il faut {need}, il reste {free}', { need: sizeText(run.room.need), free: sizeText(run.room.free) }) : '' }),
      taken: () => (file ? t('« {file} » existe déjà dans le nouveau dossier, et Kino ne remplace jamais un de tes fichiers. Déplace-le, puis reprends.', { file }) : t('Le dossier {path} contient déjà des fichiers. Vide-le ou renomme-le, puis reprends, ou choisis un autre endroit.', { path: shown(run.move?.to || '') })),
      read: () => t('Kino n’a pas pu lire « {file} ». Vérifie que ce fichier s’ouvre et que le disque est bien branché. {again}', { file, again }),
      write: () => t('Kino n’a pas pu écrire sur le nouveau disque. Vérifie qu’il est bien branché et pas protégé. {again}', { again }),
      big: () => t('Ce disque n’accepte pas un fichier aussi gros que « {file} » : il faut le formater en NTFS ou exFAT, ce qui l’efface entièrement.', { file }),
      check: () => t('« {file} » n’est pas identique dans le nouveau dossier. {again}', { file, again }),
      stopped: () => t('La copie a été arrêtée. {again}', { again }),
      stuck: () => t('Les programmes de téléchargement n’ont pas voulu s’arrêter : le disque était sans doute trop occupé. Mets les téléchargements en pause quelques minutes, puis reprends.'),
      copy: () => t('Tout est copié, mais Kino n’a pas pu enregistrer le nouveau dossier. Réessaie.'),
      start: () => t('Kino n’a pas pu démarrer avec le nouveau dossier : il utilise toujours l’ancien. Réessaie, ou regarde État du serveur.'),
      prepare: () => t('La copie n’a pas pu commencer (Docker ne répond pas ?). Réessaie dans un instant.'),
    };
    return `${(say[run.reason] || (() => t('La copie s’est arrêtée avant la fin, peut-être parce que l’ordinateur s’est éteint. {again}', { again })))()} ${t('Kino continue avec l’ancien dossier : rien n’est perdu.')}`;
  }

  /** Whether a folder inside the main one may go alone: not when a library reads it there ({ Locations } of each), it would lose its films. */
  const goesAlone = (unit, places) => !unit.with && (!unit.seen || Boolean(places && !places.some((p) => `${p}/`.startsWith(`${unit.seen}/`) || `${unit.seen}/`.startsWith(`${p}/`))));

  /** What to show of the last job: 'copying', 'erasing', 'failed', 'busy' (another job of Kino's) or ''. */
  function stageOf(data) {
    const { run, units } = data;
    if (run.state === 'running') return run.target === 'move' ? 'copying' : run.target === 'clean' ? 'erasing' : 'busy';
    // Done another way since, or that folder left Kino: nothing to resume.
    return run.state === 'failed' && run.target === 'move' && units.some((u) => u.what === run.move?.what && u.path === run.move.from) ? 'failed' : '';
  }

  const pure = { titleOf, shown, around, sizeText, percent, timeLeft, reasonText, goesAlone, stageOf };
  if (typeof document === 'undefined') { root.KinoAdminDisk = pure; return; }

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

  function unitsCard(ui, units, places) {
    const rows = units.map((u, i) => {
      if (u.what === 'temp') return '';   // an option of Administration › Téléchargements (fast-disk.js)
      const alone = goesAlone(u, places);
      const holder = units.find((o) => o.what === (u.with || (alone ? '' : 'main')));
      const inMain = u.what !== 'main' && units.some((o) => o.what === 'main' && u.path.startsWith(`${o.path}/`));
      const note = holder ? t('Suit : {name}', { name: titleOf(holder) })
        : u.what === 'main' ? (units.length > 1 ? t('Avec tout ce qu’il contient') : '') : inMain ? t('Suit le dossier principal, sauf si tu le déplaces seul') : '';
      return `<li><strong>${ui.esc(titleOf(u))}</strong> <span class="adm-muted">${ui.esc([shown(u.path), note].filter(Boolean).join(' · '))}</span>
        ${holder ? '' : `<span class="adm-actions" data-i="${i}">${ui.button({ label: t('Changer de disque'), action: 'disk-move', variant: u.what === 'main' ? 'primary' : 'ghost' })}</span>`}</li>`;
    }).join('');
    return ui.card({
      title: t('Que veux-tu déplacer ?'),
      body: `<ul class="adm-lib-folders adm-computer-folders">${rows}</ul><p class="adm-hint">${t('Kino copie tout, vérifie, puis utilise le nouveau disque. Tes fichiers d’origine restent où ils sont jusqu’à ce que tu les effaces ici.')}</p>
        <p class="adm-hint">${t('Tu peux mettre chaque dossier sur un disque différent. Un film encore partagé occupe alors de la place deux fois, jusqu’à la fin de son partage.')}</p>`,
    });
  }

  function oldCard(ui, old) {
    if (!old.length) return '';
    return ui.card({
      title: n(old.length, 'Ancienne copie à effacer', 'Anciennes copies à effacer'),
      intro: t('Kino ne s’en sert plus, mais elle occupe toujours sa place. Lance d’abord un ou deux films pour vérifier que tout va bien.'),
      body: `<ul class="adm-lib-folders adm-computer-folders">${old.map((o, i) => `<li><strong>${ui.esc(shown(o.path))}</strong> <span class="adm-muted">${ui.esc(t('Maintenant dans {path}', { path: shown(o.to) }))}</span>
        <span class="adm-actions" data-old="${i}">${ui.button({ label: t('Effacer l’ancienne copie'), action: 'disk-clean', variant: 'danger' })}</span></li>`).join('')}</ul>`,
    });
  }

  function copyingCard(ui, run, first) {
    const { move, progress } = run;
    const copying = ['prepare', 'move', null].includes(run.step);
    const pct = percent(progress);
    const text = copying ? (progress ? t('{done} sur {total}', { done: sizeText(progress.done), total: sizeText(progress.total) }) : t('Kino compte tes fichiers…'))
      : run.step === 'finish' ? t('Dernières vérifications : les téléchargements sont en pause quelques minutes…') : t('Kino redémarre avec le nouveau disque…');
    return ui.card({
      title: t('Copie en cours'),
      intro: move ? t('De {from} vers {to}', { from: shown(move.from), to: shown(move.to) }) : '',
      body: `${progress ? `<progress max="100" value="${pct}" aria-label="${ui.esc(t('{pct} % copiés', { pct }))}"></progress>` : ''}
        <p role="status">${ui.esc([progress && copying ? t('{pct} %', { pct }) : '', text, copying ? timeLeft(first, progress, Date.now()) : ''].filter(Boolean).join(' · '))}</p>
        <p class="adm-hint">${t('Tu peux fermer cette page et regarder tes films : la copie continue. À la fin, Kino redémarre et une lecture en cours s’arrête. Laisse l’ordinateur allumé ; s’il s’éteint, tu pourras reprendre ici.')}</p>`,
      footer: copying && run.step === 'move' ? ui.button({ label: t('Arrêter la copie'), action: 'disk-stop', variant: 'danger' }) : '',
    });
  }

  async function mount(view, ctx) {
    const { ui } = ctx;
    let data = null;
    let places = null;      // the folders the libraries read, as the server names them; null: unknown
    let first = null;       // the first look at the copy's progress, for the time left
    let followed = '';      // the job followed from this page, whose end is told
    let busy = false;
    const paint = (html) => { if (ctx.isCurrent()) view.innerHTML = html; };
    const heading = () => ui.header({ title: t('Changer de disque'), intro: t('Mets tes films, tes séries ou tes téléchargements sur un autre disque. Kino garde tout le reste : tes médiathèques, ce que chacun a vu, les demandes.') });
    const back = () => `<div class="adm-actions">${ui.button({ label: t('Retour aux médiathèques'), action: 'disk-back' })}</div>`;
    const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

    function show() {
      const { run } = data;
      const stage = stageOf(data);
      const working = {
        copying: () => copyingCard(ui, run, first),
        erasing: () => ui.card({ title: t('Effacement de l’ancienne copie'), body: `${run.progress ? `<progress max="100" value="${percent(run.progress)}" aria-label="${ui.esc(t('{pct} % effacés', { pct: percent(run.progress) }))}"></progress>` : ''}<p role="status">${t('Kino efface les fichiers déjà présents sur le nouveau disque…')}</p>` }),
        busy: () => ui.card({ title: t('Un instant…'), body: `<p role="status">${t('Une mise à jour est en cours. Cette page continue toute seule après.')}</p>` }),
      }[stage];
      if (working) { paint(heading() + working() + back()); return; }
      const failed = stage === 'failed' ? ui.card({
        title: t('La copie n’est pas terminée'),
        body: `<p class="form-error" role="alert">${ui.esc(reasonText(run))}</p>`,
        footer: ui.button({ label: t('Reprendre'), action: 'disk-again', variant: 'primary' }),
      }) : '';
      paint(heading() + failed + oldCard(ui, data.old) + unitsCard(ui, data.units, places) + back());
    }

    /** Says how the job followed here ended; what failed is on the page. */
    function tellEnd({ run }) {
      if (run.state !== 'done') return;
      if (run.target === 'move') ui.toast(t('C’est fait : Kino utilise maintenant {path}.', { path: shown(run.move?.to || '') }), 'good');
      if (run.target === 'clean') {
        ui.toast(run.kept ? n(run.kept, 'Ancienne copie effacée, sauf {n} fichier que Kino ne retrouve pas à l’identique sur le nouveau disque : regarde-le avant de le supprimer toi-même.', 'Ancienne copie effacée, sauf {n} fichiers que Kino ne retrouve pas à l’identique sur le nouveau disque : regarde-les avant de les supprimer toi-même.')
          : t('Ancienne copie effacée.'), 'good');
      }
    }

    async function refresh() {
      if (!data) paint(ui.loading(t('Lecture des dossiers…')));
      const libraries = ctx.api('/Library/VirtualFolders').then((list) => list.flatMap((lib) => lib.Locations || []).map((p) => p.replace(/\/$/, '')), () => null);
      try { [data, places] = await Promise.all([call(), libraries]); } catch (err) {
        paint(heading() + ui.empty({ title: t('Pas disponible ici'), text: err.silent ? t('Cette installation ne peut pas changer de disque depuis cette page. Mets Kino à jour, ou suis le guide d’installation.') : err.message }) + back());
        return;
      }
      if (!ctx.isCurrent()) return;
      show();
      while (ctx.isCurrent() && data.run.state === 'running') {
        followed = data.run.target;
        await wait(POLL_MS);
        // Away for a moment while Kino starts again: asked once more.
        const now = ctx.isCurrent() ? await call().catch(() => null) : null;
        if (!now || !ctx.isCurrent()) continue;
        data = now;
        if (data.run.progress && data.run.step === 'move') first ??= { at: Date.now(), done: data.run.progress.done };
        if (!data.run.progress) first = null;
        show();
      }
      if (ctx.isCurrent() && followed) { tellEnd(data); followed = ''; }
    }

    /** Copies `what` into the folder `path`, once the owner agrees. */
    async function move(what, path) {
      const plan = await call('', 'POST', { what, path, ask: true });
      const ok = await ui.confirm({
        title: t('Tout copier dans {path} ?', { path: shown(plan.to) }),
        text: t('Kino copie {from}, ce qui peut prendre plusieurs heures s’il y a beaucoup de films. Tu peux continuer à les regarder. À la fin, les téléchargements s’arrêtent quelques minutes et Kino redémarre : une lecture en cours s’arrête. Tes fichiers d’origine ne sont pas effacés.', { from: shown(plan.from) }),
        confirmLabel: t('Copier'),
      });
      if (!ok || !ctx.isCurrent()) return;
      first = null;
      await call('', 'POST', { what, path });
    }

    async function choose(unit) {
      const path = await root.KinoAdminFolders.pick(ui, t('Où mettre ce dossier ?'), unit.what === 'downloads'
        ? t('Ouvre ton nouveau disque et choisis-le. Kino y crée son propre dossier, « Kino-Telechargements », et ne touche à rien d’autre.')
        : t('Ouvre ton nouveau disque et choisis-le. Kino y crée un dossier du même nom, et ne touche à rien d’autre.'));
      if (path && ctx.isCurrent()) await move(unit.what, path);
    }

    async function erase(old) {
      const ok = await ui.confirm({
        title: t('Effacer l’ancienne copie ?'),
        text: t('Les fichiers de {path} sont supprimés pour de bon, sans passer par la corbeille. Kino n’efface que ceux qu’il retrouve à l’identique dans {to}. Ce que tu y as mis depuis reste là.', { path: shown(old.path), to: shown(old.to) }),
        confirmLabel: t('Effacer'), danger: true,
      });
      if (ok && ctx.isCurrent()) await call('/clean', 'POST', { path: old.path });
    }

    async function stop() {
      const ok = await ui.confirm({ title: t('Arrêter la copie ?'), text: t('Kino continue avec l’ancien dossier. Ce qui est déjà copié est gardé, tu pourras reprendre plus tard.'), confirmLabel: t('Arrêter la copie'), danger: true });
      if (ok && ctx.isCurrent()) await call('', 'DELETE');
    }

    /** One thing at a time; a failure is said, then the page shows how things really are. */
    async function act(work, following = false) {
      if (busy) return;
      busy = true;
      try { await work(); } catch (err) { if (ctx.isCurrent()) ui.toast(err.message || t('Une erreur est survenue.'), 'bad'); } finally { busy = false; }
      if (!following && ctx.isCurrent()) await refresh();   // the copy is already followed
    }

    view.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-adm-action]');
      if (!btn || !data) return;
      const actions = {
        'disk-back': () => ctx.go('#/admin/libraries'),
        'disk-move': () => act(() => choose(data.units[btn.closest('[data-i]').dataset.i])),
        'disk-again': () => act(() => move(data.run.move.what, around(data.run.move.to))),
        'disk-clean': () => act(() => erase(data.old[btn.closest('[data-old]').dataset.old])),
        'disk-stop': () => act(stop, true),
      };
      actions[btn.dataset.admAction]?.();
    });
    await refresh();
  }

  root.KinoAdminDisk = { ...pure, call, mount };
})(typeof window !== 'undefined' ? window : globalThis);
