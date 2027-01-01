// Kino admin: « Télécharger d'abord sur un disque rapide », a card of Administration › Téléchargements. An option: the files being
// downloaded are written in a folder on a fast disk (an SSD), then put in their place in one go once complete, which spares a hard disk.
// The updater service does the change (/update-api/move, what: 'temp'); the copy is followed on #/admin/libraries/disque.
// API: window.KinoAdminFast = { load, cardHTML, turnOn, turnOff, placeOf }.
(function (root) {
  'use strict';

  const { t } = root.KinoI18n;
  const Disk = root.KinoAdminDisk;
  const FOLLOW = '#/admin/libraries/disque';

  /** What the service says → { on, path, home, copying }; null when this installation cannot. */
  function placeOf(data) {
    const unit = data?.units?.find((u) => u.what === 'temp');
    if (!unit) return null;
    return { on: unit.path !== unit.home, path: unit.path, home: unit.home, copying: data.run?.state === 'running' };
  }

  const load = () => Disk.call().then(placeOf, () => null);

  function cardHTML(ui, place) {
    if (!place) return '';
    const buttons = place.copying ? ui.button({ label: t('Suivre la copie'), action: 'fast-follow' })
      : place.on ? ui.button({ label: t('Changer de disque'), action: 'fast-on' }) + ui.button({ label: t('Désactiver'), action: 'fast-off' })
        : ui.button({ label: t('Choisir un disque rapide'), action: 'fast-on', variant: 'primary' });
    return ui.card({
      title: t('Télécharger d’abord sur un disque rapide'),
      intro: t('Un disque dur classique ralentit quand plusieurs téléchargements y écrivent ensemble. Avec cette option, les fichiers en cours vont sur un disque rapide (SSD), puis Kino les range d’un seul trait à leur place habituelle.'),
      body: `<p>${place.on ? ui.badge(t('Activé'), 'good') : ui.badge(t('Désactivé'))} ${place.on ? ui.esc(Disk.shown(place.path)) : ''}</p>
        <p class="adm-hint">${t('Kino laisse toujours au moins 20 Go libres sur ce disque : un téléchargement trop gros va directement à sa place habituelle.')}</p>
        <div class="req-adm-actions">${buttons}</div>`,
    });
  }

  /** Asks, then starts; true once the work has begun. */
  async function start(ui, path, title, label) {
    const plan = await Disk.call('', 'POST', { what: 'temp', path, ask: true });
    const ok = await ui.confirm({
      title, confirmLabel: label,
      text: t('Les téléchargements s’arrêtent pendant que Kino copie ceux en cours dans {path}, puis ils reprennent où ils en étaient. Kino redémarre à la fin : une lecture en cours s’arrête.', { path: Disk.shown(plan.to) }),
    });
    if (!ok) return false;
    await Disk.call('', 'POST', { what: 'temp', path });
    return true;
  }

  async function turnOn(ui) {
    const path = await root.KinoAdminFolders.pick(ui, t('Quel est ton disque rapide ?'), t('Ouvre un disque SSD, différent de celui où sont tes films, et choisis-le. Kino y crée son propre dossier, « Kino-En-cours », et ne touche à rien d’autre.'));
    return path ? start(ui, path, t('Utiliser ce disque rapide ?'), t('Activer')) : false;
  }

  const turnOff = (ui, place) => start(ui, place.home, t('Ne plus utiliser le disque rapide ?'), t('Désactiver'));

  root.KinoAdminFast = { placeOf, load, cardHTML, turnOn, turnOff, FOLLOW };
})(typeof window !== 'undefined' ? window : globalThis);
