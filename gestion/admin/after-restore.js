// Kino administration: the last checks once the server went back to a backup, above all one from another computer (a NAS that
// takes over from a PC). A backup brings the accounts, the libraries and what was watched, not what ties Kino to its machine:
// the services' key, the graphics card and where the folders are. The first two are put right here at once; the folders are
// asked for in « Dossiers de cet ordinateur » (computer-folders.js). Page: #/admin/backup/suite, opened by backup.js; the same
// points show in État du serveur (health-checks.js `moved`). API: window.KinoAdminAfterRestore = { mount }.
(function (root) {
  'use strict';

  const { t } = root.KinoI18n;
  const ENCODING = '/System/Configuration/encoding';

  /** A call to one of Kino's services: its data, or null. */
  async function service(path, method = 'GET', body = undefined) {
    try {
      const res = await fetch(path, {
        method, headers: { 'X-Kino-Token': root.KinoServer.current()?.token || '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      return json?.ok ? json.data : null;
    } catch { return null; }
  }

  /** The services' key: made again when the server no longer knows it. */
  async function key() {
    const title = t('Clé des services de Kino');
    const tried = await service('/keys-api/keys/kino/test', 'POST', {});
    if (tried?.ok) return { title, state: 'ok', text: t('Elle fonctionne.') };
    const made = await service('/keys-api/keys/kino/create', 'POST', {});
    return made?.ok ? { title, state: 'ok', text: t('Le serveur ne la connaissait plus : Kino en a créé une nouvelle.') }
      : { title, state: 'bad', text: t('Kino n’a pas pu la recréer. Essaie dans « Clés et services ».'), href: '#/admin/keys', label: t('Régler les clés') };
  }

  /** The conversion of films: no longer given to a card this Kino does not have. */
  async function conversion(ctx) {
    const title = t('Conversion des films');
    const [encoding, options] = await Promise.all([ctx.api(ENCODING), service('/update-api/options')]);
    if (!root.KinoHealthChecks.missingCard(encoding, options)) return { title, state: 'ok', text: t('Rien à changer.') };
    await ctx.api(ENCODING, { method: 'POST', body: { ...encoding, HardwareAccelerationType: 'none' } });
    return { title, state: 'ok', text: t('Elle était réglée pour une carte graphique que Kino n’a pas ici : le processeur s’en charge. Si cet appareil a une carte ou une puce graphique, active-la dans Options.'), href: '#/admin/options', label: t('Voir les options') };
  }

  async function folders(ctx) {
    const title = t('Dossiers de films');
    const [libs, given] = await Promise.all([ctx.api('/Library/VirtualFolders'), service('/update-api/folders')]);
    const lost = root.KinoHealthChecks.lostFolders(libs, given);
    if (!lost.length) return { title, state: 'ok', text: t('Tous à leur place.') };
    return { title, state: 'warn', text: t('Kino ne sait pas où ils sont sur cet appareil : {names}. Montre-les-lui, et tes titres se remettent à marcher.', { names: lost.map((f) => `« ${f.name} »`).join(', ') }), href: '#/admin/libraries/dossier', label: t('Retrouver mes dossiers'), first: true };
  }

  function rowHTML(ui, r) {
    const badge = r.state === 'ok' ? ui.badge(t('OK'), 'good') : r.state === 'warn' ? ui.badge(t('À faire'), 'warn') : ui.badge(t('Problème'), 'bad');
    const link = r.href ? `<a class="${r.first ? 'btn btn-primary adm-btn adm-btn--primary' : 'adm-health-link'}" href="${r.href}">${ui.esc(r.label)}</a>` : '';
    return `<li class="adm-health-row"><span class="adm-health-state">${badge}</span><span class="adm-health-text"><strong>${ui.esc(r.title)}</strong><span>${ui.esc(r.text)}</span>${link}</span></li>`;
  }

  async function mount(view, ctx) {
    const { ui } = ctx;
    view.innerHTML = ui.loading(t('Dernières vérifications…'));
    const failed = (title) => (err) => ({ title, state: 'bad', text: err?.message || t('Kino n’a pas pu vérifier ce point.') });
    const rows = await Promise.all([
      folders(ctx).catch(failed(t('Dossiers de films'))), key(), conversion(ctx).catch(failed(t('Conversion des films'))),
    ]);
    if (!ctx.isCurrent()) return;
    view.innerHTML = ui.header({
      title: t('Dernières vérifications'),
      intro: t('Kino est revenu à une sauvegarde. Si elle vient d’un autre appareil, voici ce qui en dépendait.'),
    }) + ui.card({
      title: rows.every((r) => r.state === 'ok') ? t('Tout est en ordre') : t('Il reste une chose à faire'),
      body: `<ul class="adm-health-list">${rows.map((r) => rowHTML(ui, r)).join('')}</ul>
        <p class="adm-hint">${t('Les demandes, les téléchargements et l’accès depuis l’extérieur ne font pas partie d’une sauvegarde : sur un nouvel appareil, active-les de nouveau dans Options.')}</p>`,
      footer: ui.button({ label: t('Revérifier'), action: 'after-again' }),
    });
    view.querySelector('[data-adm-action="after-again"]').addEventListener('click', () => mount(view, ctx));
  }

  root.KinoAdminAfterRestore = { mount };
})(typeof window !== 'undefined' ? window : globalThis);
