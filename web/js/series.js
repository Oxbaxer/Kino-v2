// Kino v2 mockup: series. Seasons and episodes of a demo series, where you are in it, and its section on the
// title page (season picker, episode strip, « À suivre »).
// API: window.KinoSeries = { episodes(t, season), episode(t, season, ep), current(t), next(t, season, ep),
//                            markPlayed(t, season, ep, progress), playLabel(t), section(t), mount(view, t, signal) }
(function () {
  'use strict';

  const { still, esc } = window.KinoArt;
  const saved = JSON.parse(localStorage.getItem('kino2.series') || '{}');
  const save = () => localStorage.setItem('kino2.series', JSON.stringify(saved));

  /** Where the viewer is: [season, episode, progress of that episode]. */
  const current = (t) => saved[t.id] || t.at || [1, 1, 0];

  /** One episode: number, length (a little different each time) and how much of it was seen. */
  function episode(t, season, ep) {
    const [cs, ce, cp] = current(t);
    const mins = Math.max(18, t.mins + ((season * 7 + ep * 13) % 11) - 5);
    const seen = season < cs || (season === cs && ep < ce) ? 1 : season === cs && ep === ce ? cp : 0;
    return { season, ep, mins, seen, title: `Épisode ${ep}` };
  }

  const episodes = (t, season) => Array.from({ length: t.episodes[season - 1] || 0 }, (_, i) => episode(t, season, i + 1));

  /** The episode after this one, across seasons; null at the end of the series. */
  function next(t, season, ep) {
    if (ep < t.episodes[season - 1]) return [season, ep + 1];
    return season < t.episodes.length ? [season + 1, 1] : null;
  }

  function markPlayed(t, season, ep, progress) {
    saved[t.id] = progress > 0.95 ? [...(next(t, season, ep) || [season, ep]), 0] : [season, ep, progress];
    save();
  }

  function playLabel(t) {
    const [s, e, p] = current(t);
    const started = s > 1 || e > 1 || p > 0;
    return `${started ? 'Reprendre' : 'Commencer'} · S${s} É${e}`;
  }

  function epCard(t, x, upNext) {
    const left = x.seen > 0 && x.seen < 1 ? `Il reste ${Math.round(x.mins * (1 - x.seen))} min` : `${x.mins} min`;
    return `<li class="ep${x.seen >= 1 ? ' is-seen' : ''}${upNext ? ' is-next' : ''}">
      <button class="ep-link" type="button" data-play="${t.id}" data-season="${x.season}" data-ep="${x.ep}"
        aria-label="${esc(`Lire l’${x.title.toLowerCase()} de la saison ${x.season}${x.seen >= 1 ? ', déjà vu' : ''}`)}">
        <span class="ep-art"><img src="${still(t, x.season, x.ep)}" alt="" loading="lazy" decoding="async" width="640" height="360">
          <span class="ep-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></span>
          ${x.seen >= 1 ? '<span class="ep-seen" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7"/></svg></span>' : ''}
          ${upNext ? '<span class="ep-badge">À suivre</span>' : ''}
        </span>
        ${x.seen > 0 && x.seen < 1 ? `<span class="progress"><i style="--p:${x.seen}"></i></span>` : ''}
        <span class="ep-name"><b>${x.ep}</b>${esc(x.title)}</span>
        <span class="ep-meta">${left}</span>
      </button></li>`;
  }

  function strip(t, season) {
    const [cs, ce] = current(t);
    return episodes(t, season).map((x) => epCard(t, x, season === cs && x.ep === ce)).join('');
  }

  function seasonCount(t, season) {
    const list = episodes(t, season);
    const seen = list.filter((x) => x.seen >= 1).length;
    return seen === list.length ? 'Saison vue' : seen ? `${seen} sur ${list.length} vus` : `${list.length} épisodes`;
  }

  function section(t) {
    const [cs] = current(t);
    const seasons = t.episodes.map((_, i) => i + 1);
    const picker = seasons.length > 1
      ? `<div class="segmented seasons" role="group" aria-label="Saison">
          <span class="segmented-lens" aria-hidden="true"></span>
          ${seasons.map((s) => `<button type="button" data-season-pick="${s}" data-focus aria-pressed="${s === cs}">Saison ${s}</button>`).join('')}
        </div>`
      : '<p class="season-solo">Saison 1</p>';
    return `<section class="episodes" aria-labelledby="ep-title">
        <div class="episodes-head">
          <h2 class="shelf-title" id="ep-title">Épisodes</h2>
          ${picker}
          <span class="season-count" aria-live="polite">${seasonCount(t, cs)}</span>
        </div>
        <ul class="track ep-track" role="list" data-season="${cs}">${strip(t, cs)}</ul>
      </section>`;
  }

  /** Changing season slides the strip in the direction of travel; « À suivre » is brought into view. */
  function mount(view, t, signal) {
    const track = view.querySelector('.ep-track');
    const count = view.querySelector('.season-count');
    const reveal = () => {
      const upNext = track.querySelector('.is-next');
      track.scrollTo({ left: upNext ? Math.max(0, upNext.offsetLeft - track.offsetLeft - 40) : 0 });
    };
    requestAnimationFrame(reveal);
    // After watching, the strip, the counter and the main button follow where the viewer now is.
    addEventListener('kino:progress', (e) => {
      if (e.detail.id !== t.id) return;
      const [cs, ce] = current(t);
      const play = view.querySelector('.detail [data-play]');
      if (play) {
        play.dataset.season = String(cs);
        play.dataset.ep = String(ce);
        play.lastChild.textContent = playLabel(t);
      }
      view.querySelector(`[data-season-pick="${cs}"]`)?.click();
      if (Number(track.dataset.season) === cs) { track.innerHTML = strip(t, cs); count.textContent = seasonCount(t, cs); reveal(); }
    }, { signal });
    view.querySelector('.seasons')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-season-pick]');
      if (!b) return;
      const from = Number(track.dataset.season), to = Number(b.dataset.seasonPick);
      if (from === to) return;
      track.dataset.season = String(to);
      track.style.setProperty('--dir', to > from ? '1' : '-1');
      track.classList.remove('is-swapping');
      void track.offsetWidth;   // restart the slide
      track.innerHTML = strip(t, to);
      track.classList.add('is-swapping');
      count.textContent = seasonCount(t, to);
      reveal();
    }, { signal });
  }

  window.KinoSeries = { episodes, episode, current, next, markPlayed, playLabel, section, mount };
})();
