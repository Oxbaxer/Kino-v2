// Kino admin: Administration › Options, the card « Passer le générique partout ». Files that name their chapters already offer it;
// for the others the server compares the sound of a season's episodes, with the free extension Intro Skipper (GPL, nothing leaves the
// server). This page adds it, starts the first search and removes it again. The player reads the result from /MediaSegments (web/js/skips.js).
// API: window.KinoAdminOpenings = { gather(ctx), card(ui, state), turnOn(ctx, say), turnOff(ctx, say), search(ctx) + the pure part }.
(function (root) {
  'use strict';

  const { t } = root.KinoI18n;
  const NAME = 'Intro Skipper';
  const GUID = 'c83d86bba1e04c35a113e2101cf4ee6b';
  const REPOSITORY = { Name: NAME, Url: 'https://intro-skipper.org/manifest.json', Enabled: true };
  const TASK = 'IntroSkipperDetectSegmentsTask';
  const POLL_MS = 1500;
  const INSTALL_TRIES = 60;
  const RESTART_TRIES = 120;
  const wait = () => new Promise((resolve) => { setTimeout(resolve, POLL_MS); });
  const same = (id) => String(id || '').replace(/-/g, '').toLowerCase() === GUID;

  /** Where the extension is: off, restart (waiting for the server to start again), on, broken. */
  function stateOf(plugins, tasks) {
    const mine = (plugins || []).filter((p) => same(p.Id) && p.Status !== 'Deleted' && p.Status !== 'Superseded' && p.Status !== 'Superceded');
    const plugin = mine.find((p) => p.Status === 'Active') || mine[0];
    if (!plugin) return { state: 'off' };
    const task = (tasks || []).find((x) => x.Key === TASK);
    const running = Boolean(task) && task.State !== 'Idle';
    return {
      state: { Active: 'on', Restart: 'restart' }[plugin.Status] || 'broken',
      version: plugin.Version, task: task?.Id || '', running, progress: running ? Math.round(task.CurrentProgressPercentage || 0) : 0,
    };
  }

  /** The server's sources of extensions with this one, or null when it is already there and used. */
  function withRepository(list) {
    const known = (list || []).find((r) => r.Url === REPOSITORY.Url);
    if (known?.Enabled) return null;
    return [...(list || []).filter((r) => r !== known), REPOSITORY];
  }

  const pure = { stateOf, withRepository, GUID };
  if (typeof window === 'undefined') { root.KinoAdminOpenings = pure; return; }

  async function gather(ctx) {
    const [plugins, tasks] = await Promise.all([ctx.api('/Plugins').catch(() => null), ctx.api('/ScheduledTasks').catch(() => null)]);
    return plugins && stateOf(plugins, tasks);
  }

  function card(ui, s) {
    if (!s) return '';
    const what = t('Kino propose déjà « Passer le générique » quand le fichier indique ses chapitres. Pour les autres séries, il peut repérer le générique en comparant le son des épisodes d’une même saison.');
    const button = {
      off: ui.button({ label: t('Repérer les génériques'), action: 'on-openings', variant: 'primary' }),
      restart: ui.button({ label: t('Redémarrer le serveur'), action: 'on-openings', variant: 'primary' }),
      on: (s.running || !s.task ? '' : ui.button({ label: t('Chercher maintenant'), action: 'search-openings' })) + ui.button({ label: t('Désactiver'), action: 'off-openings', variant: 'danger' }),
      broken: ui.button({ label: t('Désactiver'), action: 'off-openings', variant: 'danger' }),
    }[s.state];
    const badge = {
      off: ui.badge(t('Pas activé')), restart: ui.badge(t('Il reste à redémarrer le serveur'), 'warn'),
      on: ui.badge(t('Activé'), 'good') + (s.running ? ` ${ui.badge(t('Recherche en cours : {x} %', { x: s.progress }))}` : ''),
      broken: ui.badge(t('Ne marche pas avec cette version du serveur'), 'bad'),
    }[s.state];
    const more = s.state === 'on' ? t('La première recherche peut durer plusieurs heures avec une grande collection. Ensuite, les nouveaux épisodes sont traités chaque nuit.')
      : t('Kino installe pour cela une extension libre, Intro Skipper. Tout se passe sur ton serveur, rien n’est envoyé ailleurs.');
    return ui.card({ title: t('Passer le générique partout'), body: `<p>${badge}</p><p>${what}</p><p class="adm-hint">${more}</p>`, footer: button });
  }

  async function restart(ctx, say) {
    say(t('Le serveur redémarre…'));
    await ctx.api('/System/Restart', { method: 'POST' });
    await wait(); await wait();
    for (let i = 0; i < RESTART_TRIES && ctx.isCurrent(); i += 1) {
      const info = await ctx.api('/System/Info').catch(() => null);
      if (info && !info.HasPendingRestart) return;
      await wait();
    }
    if (ctx.isCurrent()) throw new Error(t('Le serveur met trop de temps à revenir. Regarde État du serveur, puis réessaie.'));
  }

  async function install(ctx, say) {
    say(t('Kino installe l’extension…'));
    const before = await ctx.api('/Repositories');
    const list = withRepository(before);
    if (list) await ctx.api('/Repositories', { method: 'POST', body: list });
    const undo = async (message) => {
      if (list) await ctx.api('/Repositories', { method: 'POST', body: before }).catch(() => null);
      throw new Error(message);
    };
    const found = (await ctx.api('/Packages').catch(() => [])).find((p) => same(p.guid));
    if (!found?.versions?.length) return undo(t('L’extension est introuvable pour cette version du serveur, ou Internet ne répond pas. Rien n’a changé.'));
    await ctx.api(`/Packages/Installed/${encodeURIComponent(found.name)}`, { method: 'POST', query: { assemblyGuid: GUID, repositoryUrl: REPOSITORY.Url } });
    for (let i = 0; i < INSTALL_TRIES && ctx.isCurrent(); i += 1) {
      if (stateOf(await ctx.api('/Plugins').catch(() => [])).state !== 'off') return undefined;
      await wait();
    }
    return ctx.isCurrent() ? undo(t('L’extension n’a pas pu être téléchargée. Réessaie plus tard.')) : undefined;
  }

  async function turnOn(ctx, say) {
    const now = await gather(ctx);
    if (now?.state === 'off') await install(ctx, say);
    if (!ctx.isCurrent()) return;
    await restart(ctx, say);
    const after = await gather(ctx);
    if (!ctx.isCurrent()) return;
    if (after?.state !== 'on') throw new Error(t('L’extension ne démarre pas avec cette version du serveur. Tu peux la désactiver ici.'));
    await search(ctx, after);
  }

  async function search(ctx, now) {
    const { task } = now || await gather(ctx) || {};
    if (task) await ctx.api(`/ScheduledTasks/Running/${encodeURIComponent(task)}`, { method: 'POST' });
  }

  async function turnOff(ctx, say) {
    const mine = (await ctx.api('/Plugins')).filter((p) => same(p.Id) && p.Status !== 'Deleted');
    for (const p of mine) await ctx.api(`/Plugins/${encodeURIComponent(p.Id)}/${encodeURIComponent(p.Version)}`, { method: 'DELETE' });
    const list = await ctx.api('/Repositories').catch(() => null);
    if (list?.some((r) => r.Url === REPOSITORY.Url)) await ctx.api('/Repositories', { method: 'POST', body: list.filter((r) => r.Url !== REPOSITORY.Url) });
    await restart(ctx, say);
  }

  root.KinoAdminOpenings = { ...pure, gather, card, turnOn, turnOff, search };
})(typeof window !== 'undefined' ? window : globalThis);
