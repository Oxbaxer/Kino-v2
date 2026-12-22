// Kino v2 mockup: « Mes préférences », each profile's own way to watch: the sound it prefers, when subtitles show,
// how they look (with a live preview on a still), and whether the next episode starts on its own. The player starts
// with these choices. Per profile (store.js, kino2.prefs).
// API: window.KinoPrefs = { read(), set(patch), startTracks(prefs), pickTracks(prefs, audio, subs), subtitleAttrs(prefs), page() }
(function () {
  'use strict';

  const TOAST_MS = 2400;
  const DEFAULTS = { audio: 'vf', subs: 'vo', size: 'm', look: 'shadow', bg: 'none', font: 'standard', position: 'bottom', autoNext: true };

  const CHOICES = {
    audio: { label: 'Son préféré', options: [['vf', 'Français'], ['vo', 'Version originale']] },
    subs: { label: 'Sous-titres', options: [['never', 'Jamais'], ['vo', 'Seulement en version originale'], ['always', 'Toujours']] },
    size: { label: 'Taille', options: [['s', 'Petite'], ['m', 'Moyenne'], ['l', 'Grande'], ['xl', 'Très grande']] },
    look: { label: 'Style', options: [['shadow', 'Ombre'], ['outline', 'Contour'], ['yellow', 'Jaune']] },
    bg: { label: 'Fond derrière le texte', options: [['none', 'Aucun'], ['light', 'Léger'], ['strong', 'Fort']] },
    font: { label: 'Police', options: [['standard', 'Standard'], ['atkinson', 'Atkinson'], ['lexend', 'Lexend'], ['serif', 'Classique']] },
    position: { label: 'Position', options: [['bottom', 'En bas'], ['raised', 'Plus haut'], ['high', 'Très haut']] },
  };
  const LIFT = ['bottom', 'raised', 'high'];

  /** Known choices only. « Bandeau » used to be a style: it is now the strong background. */
  function clean(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const old = src.look === 'band' ? { ...src, look: 'shadow', bg: 'strong' } : src;
    const out = { ...DEFAULTS, autoNext: old.autoNext !== false };
    for (const key of Object.keys(CHOICES)) if (CHOICES[key].options.some(([v]) => v === old[key])) out[key] = old[key];
    return out;
  }

  const french = (t) => /^(fr|fra|fre)\b/i.test(t?.lang || '');
  const foreign = (t) => Boolean(t?.lang) && !/^(und|zxx|mis|mul)$/i.test(t.lang) && !french(t);

  /** The same wishes on a real file's tracks. Undefined audio: the file's own choice. -1: no subtitles. Pure. */
  function pickTracks(p, audio, subs) {
    const main = audio.find((a) => a.isDefault) || audio[0];
    const best = p.audio === 'vf' ? (french(main) ? main : audio.find(french)) : (foreign(main) ? main : audio.find(foreign));
    const sound = best || main;
    const readable = subs.filter((s) => s.vttUrl && !/forc/i.test(s.label || ''));
    const wanted = p.subs === 'always' || (p.subs === 'vo' && foreign(sound));
    const text = wanted && (readable.find(french) || (p.subs === 'always' && readable[0]));
    return { audioIndex: sound?.index, subtitleIndex: text ? text.index : -1 };
  }

  /** Which audio and subtitle track the player starts with: { audio: 'vf'|'vo', subs: 'none'|'fr' }. Pure. */
  function startTracks(p) {
    const subs = p.subs === 'always' || (p.subs === 'vo' && p.audio === 'vo') ? 'fr' : 'none';
    return { audio: p.audio, subs };
  }

  if (typeof window === 'undefined') { module.exports = { clean, startTracks, pickTracks }; return; }

  const S = window.KinoStore;
  const { esc, backdrop } = window.KinoArt;
  const read = () => clean(S.read('kino2.prefs', () => ({})));
  const save = (p) => S.write('kino2.prefs', p);
  const set = (change) => save({ ...read(), ...change });

  /** Two fonts made for easier reading come from Google Fonts, only for a profile that chose one of them. */
  const FONTS = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Lexend:wght@500;600&display=swap';
  function needFonts(p) {
    if (!['atkinson', 'lexend'].includes(p.font) || document.getElementById('subtitle-fonts')) return;
    const link = document.createElement('link');
    link.id = 'subtitle-fonts';
    link.rel = 'stylesheet';
    link.href = FONTS;
    document.head.append(link);
  }
  /** What the subtitle element carries so prefs.css draws it (player and preview alike). */
  function subtitleAttrs(p) {
    needFonts(p);
    return `data-size="${p.size}" data-look="${p.look}" data-bg="${p.bg}" data-font="${p.font}" data-lift="${LIFT.indexOf(p.position)}"`;
  }

  function explain(p) {
    const t = startTracks(p);
    const sound = p.audio === 'vo' ? 'en version originale' : 'en français';
    const subs = t.subs === 'fr' ? 'avec les sous-titres en français' : 'sans sous-titres';
    return `Un film démarre ${sound}, ${subs}. Tu peux toujours changer pendant le film.`;
  }

  const chips = (key, value) => `<div class="filters" role="group" aria-label="${esc(CHOICES[key].label)}">${CHOICES[key].options.map(([v, l]) =>
      `<button type="button" class="filter" data-key="${key}" data-value="${v}" data-focus aria-pressed="${value === v}">${esc(l)}</button>`).join('')}</div>`;

  function page() {
    const p = read();
    const me = window.KinoProfiles.current();
    const still = window.KinoData.byId('mood') || window.KinoData.titles[0];
    const html = `<header class="page-head">
        <h1 class="page-title">Mes préférences</h1>
        <p class="admin-sub prefs-lead">Pour ${esc(me.name)} seulement : chacun règle les siens.</p>
      </header>
      <div class="admin-grid prefs-grid">
        <div class="prefs-col">
        <section class="admin-card glass prefs-card" aria-labelledby="pr-sound">
          <h2 id="pr-sound">Son et sous-titres</h2>
          <p class="setting-lead">${CHOICES.audio.label}</p>${chips('audio', p.audio)}
          <p class="setting-lead">${CHOICES.subs.label}</p>${chips('subs', p.subs)}
          <p class="admin-sub setting-note" data-explain>${explain(p)}</p>
        </section>
        <section class="admin-card glass prefs-card" aria-labelledby="pr-next">
          <h2 id="pr-next">Séries</h2>
          <button type="button" class="switch" role="switch" data-key="autoNext" data-focus aria-checked="${p.autoNext}">
            <span class="switch-track" aria-hidden="true"><i></i></span><span>Lancer l’épisode suivant tout seul</span></button>
          <p class="admin-sub setting-note" data-next-note>${p.autoNext ? 'À la fin d’un épisode, le suivant démarre après 20 secondes.' : 'À la fin d’un épisode, Kino attend que tu choisisses.'}</p>
        </section>
        ${window.KinoInstall.card()}
        </div>
        <section class="admin-card glass prefs-card" aria-labelledby="pr-look">
          <h2 id="pr-look">Allure des sous-titres</h2>
          <div class="prefs-preview" style="background-image:url('${backdrop(still)}')" aria-hidden="true">
            <p class="subtitle prefs-sub" ${subtitleAttrs(p)}>Alors restons.</p>
          </div>
          <p class="setting-lead">${CHOICES.size.label}</p>${chips('size', p.size)}
          <p class="setting-lead">${CHOICES.look.label}</p>${chips('look', p.look)}
          <p class="setting-lead">${CHOICES.bg.label}</p>${chips('bg', p.bg)}
          <p class="setting-lead">${CHOICES.font.label}</p>${chips('font', p.font)}
          <p class="admin-sub setting-note">Atkinson et Lexend aident quand les lettres se mélangent.</p>
          <p class="setting-lead">${CHOICES.position.label}</p>${chips('position', p.position)}
          <p class="admin-sub setting-note">Plus haut si ta télé coupe le bas de l’image.</p>
        </section>
        ${window.KinoHomeOrder.card()}
      </div>`;
    return { html, ambient: still, mount };
  }

  function mount(view, setAmbient, signal) {
    let p = read();
    let toastTimer = 0;
    signal.addEventListener('abort', () => clearTimeout(toastTimer));
    const toast = () => {
      view.querySelector('.toast')?.remove();
      clearTimeout(toastTimer);
      view.insertAdjacentHTML('beforeend', '<div class="toast glass" role="status"><span>Enregistré.</span></div>');
      const el = view.querySelector('.toast');
      toastTimer = setTimeout(() => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 260); }, TOAST_MS);
    };
    window.KinoHomeOrder.mount(view, signal, toast);
    window.KinoInstall.mount(view, signal);
    view.querySelector('.prefs-grid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-key]');
      if (!b) return;
      const key = b.dataset.key;
      const value = b.dataset.value ?? b.getAttribute('aria-checked') !== 'true';
      if (p[key] === value) return;
      p = { ...p, [key]: value };
      save(p);
      if (b.dataset.value) view.querySelectorAll(`[data-key="${key}"]`).forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      else b.setAttribute('aria-checked', String(value));
      needFonts(p);
      Object.assign(view.querySelector('.prefs-sub').dataset, { size: p.size, look: p.look, bg: p.bg, font: p.font, lift: LIFT.indexOf(p.position) });
      view.querySelector('[data-explain]').textContent = explain(p);
      view.querySelector('[data-next-note]').textContent = p.autoNext ? 'À la fin d’un épisode, le suivant démarre après 20 secondes.' : 'À la fin d’un épisode, Kino attend que tu choisisses.';
      toast();
    }, { signal });
  }

  window.KinoPrefs = { read, set, startTracks, pickTracks, subtitleAttrs, LIFT, page };
})();
