// Kino v2 mockup: series. Seasons and episodes of a demo series, where you are in it, and its section on the
// title page (season picker, episode strip, « À suivre »).
// Episodes and seasons can be marked as seen; random play shuffles the whole series, or one season (episodes.js).
// API: window.KinoSeries = { all(t), nameOf(t, season), episodes(t, season), episode(t, season, ep), current(t), next(t, season, ep), previous(t, season, ep),
//                            markPlayed(t, season, ep, progress), playLabel(t), canShuffle(t, season?), section(t), mount(view, t, signal) }
(function () {
  'use strict';

  const { still, esc } = window.KinoArt;
  // Where each series is, for the profile in use. The owner's profile starts from the demo's places, the others
  // from the first episode.
  const E = window.KinoEpisodes;
  let saved, marks;   // marks: the demo's episodes marked by hand, { series: { '1-2': 1 } }
  const load = () => { saved = window.KinoStore.read('kino2.series', () => ({})); marks = window.KinoStore.read('kino2.epseen', () => ({})); };
  load();
  addEventListener('kino:profile', load);
  const save = () => window.KinoStore.write('kino2.series', saved);
  const isOwner = () => window.KinoStore.profile() === window.KinoStore.OWNER;

  /** Where the viewer is: [season, episode, progress of that episode]. */
  const current = (t) => t.live ? t.at || [1,1,0] : saved[t.id] || (isOwner() && t.at) || [1, 1, 0];

  /** One episode: number, length (a little different each time) and how much of it was seen. */
  function episode(t, season, ep) {
    if(t.live)return t.episodeList.find(x=>x.season===season&&x.ep===ep);
    const [cs, ce, cp] = current(t);
    const mins = Math.max(18, t.mins + ((season * 7 + ep * 13) % 11) - 5);
    const reached = season < cs || (season === cs && ep < ce) ? 1 : season === cs && ep === ce ? cp : 0;
    const seen = marks[t.id]?.[`${season}-${ep}`] ?? reached;
    return { id: `${season}-${ep}`, season, ep, mins, seen, title: tr('Épisode {ep}',{ep}) };
  }

  const episodes = (t, season) => t.live ? t.episodeList.filter(x=>x.season===season) : Array.from({ length: t.episodes[season - 1] || 0 }, (_, i) => episode(t, season, i + 1));

  const seasonsOf = (t) => t.seasonNumbers || t.episodes.map((_, i) => i + 1);
  const all = (t) => (t.live ? t.episodeList : seasonsOf(t).flatMap((s) => episodes(t, s)));
  const nameOf = (t, season) => E.seasonName(season, t.live && episodes(t, season).find((x) => x.seasonName)?.seasonName);

  /** Marks episodes as seen, or not any more: on the server, else in this profile's demo. Throws when refused. */
  async function setSeen(t, list, on) {
    if (t.live) {
      if (t.other) await window.KinoOthers.setSeen(t, list.map((x) => [x.season, x.ep]), on);
      else for (let i = 0; i < list.length; i += 6) {   // a few at a time: a season can hold many
        await Promise.all(list.slice(i, i + 6).map((x) => window.KinoServer.api(`/UserPlayedItems/${encodeURIComponent(x.id)}?userId=${encodeURIComponent(window.KinoLive.uid)}`, { method: on ? 'POST' : 'DELETE' })));
      }
      t.episodeList = E.mark(t.episodeList, list.map((x) => x.id), on);
      t.at = window.KinoLive.place(t.episodeList);
      t.played = t.episodeList.every((x) => x.seen >= 1 || !x.season);
      return;
    }
    marks = { ...marks, [t.id]: { ...marks[t.id], ...Object.fromEntries(list.map((x) => [x.id, on ? 1 : 0])) } };
    window.KinoStore.write('kino2.epseen', marks);
    const [cs, ce] = current(t);
    if (on && episode(t, cs, ce).seen >= 1) {   // « À suivre » moves past what is now seen
      const rest = all(t);
      const from = rest.findIndex((x) => x.season === cs && x.ep === ce);
      const next = rest.slice(from).find((x) => x.seen < 1);
      if (next) { saved = { ...saved, [t.id]: [next.season, next.ep, 0] }; save(); }
    }
  }

  /** The episode after this one, across seasons; null at the end of the series. */
  function next(t, season, ep) {
    if(t.live){
      const index=t.episodeList.findIndex(x=>x.season===season&&x.ep===ep);
      const n=t.episodeList[index+1];
      return n && index>=0 && Boolean(n.season)===Boolean(season)?[n.season,n.ep]:null;
    }
    if (ep < t.episodes[season - 1]) return [season, ep + 1];
    return season < t.episodes.length ? [season + 1, 1] : null;
  }

  /** The episode before this one, across seasons; null at the start. */
  function previous(t, season, ep) {
    const list = all(t).filter((x) => Boolean(x.season) === Boolean(season));
    const p = list[list.findIndex((x) => x.season === season && x.ep === ep) - 1];
    return p ? [p.season, p.ep] : null;
  }

  function markPlayed(t, season, ep, progress) {
    saved[t.id] = progress > 0.95 ? [...(next(t, season, ep) || [season, ep]), 0] : [season, ep, progress];
    save();
  }

  function playLabel(t) {
    const [s, e, p] = current(t);
    if(t.live)return t.at ? (p?tr('Reprendre'):episode(t,s,e)?.seen===1?tr('Revoir'):tr('Lire'))+(s?' · S'+s+tr(' É')+e:' · '+tr('Bonus {e}',{e})) : tr('Aucun épisode');
    const started = s > 1 || e > 1 || p > 0;
    return `${started ? tr('Reprendre') : tr('Commencer')} · S${s}${tr(' É')}${e}`;
  }

  function epCard(t, x, upNext) {
    const left = x.seen > 0 && x.seen < 1 ? tr('Il reste {x} min',{x:Math.round(x.mins * (1 - x.seen))}) : `${x.mins} min`;
    const seen = x.seen >= 1;
    return `<li class="ep${seen ? ' is-seen' : ''}${upNext ? ' is-next' : ''}">
      <button class="ep-link" type="button" data-focus data-play="${t.id}" data-season="${x.season}" data-ep="${x.ep}"
        aria-label="${esc(tr('Lire l’épisode {ep}, {t} : {title}{x}',{ep:x.ep,t:nameOf(t, x.season),title:x.title,x:seen ? tr(', déjà vu') : ''}))}">
        <span class="ep-art"><img src="${still(t, x.season, x.ep)}" alt="" loading="lazy" decoding="async" width="640" height="360">
          <span class="ep-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></span>
          ${upNext ? '<span class="ep-badge">'+tr('À suivre')+'</span>' : ''}
        </span>
        ${x.seen > 0 && x.seen < 1 ? `<span class="progress"><i style="--p:${x.seen}"></i></span>` : ''}
        <span class="ep-name"><b>${x.ep}</b>${esc(x.title)}</span>
        <span class="ep-meta">${left}</span>
        ${x.line ? `<span class="ep-line">${esc(x.line)}</span>` : ''}
      </button>
      <button class="ep-seen" type="button" data-focus data-ep-seen="${esc(x.id)}" aria-pressed="${seen}" title="${seen ? tr('Marquer comme non vu') : tr('Marquer comme vu')}"
        aria-label="${esc(tr('{x} : épisode {ep}, {title}',{x:seen ? tr('Marquer comme non vu') : tr('Marquer comme vu'),ep:x.ep,title:x.title}))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg></button></li>`;
  }

  function strip(t, season) {
    const [cs, ce] = current(t);
    return episodes(t, season).map((x) => epCard(t, x, season === cs && x.ep === ce)).join('');
  }

  function seasonCount(t, season) {
    return E.seasonCount(episodes(t, season));
  }
  const isSeasonSeen = (t, season) => episodes(t, season).every((x) => x.seen >= 1);
  const seasonButton = (t, season) => (isSeasonSeen(t, season) ? tr('Tout marquer non vu') : tr('Tout marquer vu'));

  /** Random play is offered from three episodes on: over the whole series beside « Reprendre », over one season beside its name. */
  const canShuffle = (t, season) => (season == null ? E.regular(all(t)) : episodes(t, season)).length > 2;

  const MANY_SEASONS = 8;

  function section(t) {
    const [cs] = current(t);
    const seasons = seasonsOf(t);
    const many = seasons.length > MANY_SEASONS;   // numbers on several lines: every season in view, without scrolling
    if (!all(t).length) return '';
    const picker = seasons.length > 1
      ? `<div class="segmented seasons${many ? ' is-many' : ''}" role="group" aria-label="${tr('Saison')}">
          ${many ? `<span class="seasons-label" aria-hidden="true">${tr('Saison')}</span>` : '<span class="segmented-lens" aria-hidden="true"></span>'}
          ${seasons.map((s) => `<button type="button" data-season-pick="${s}" data-focus aria-pressed="${s === cs}" aria-label="${esc(nameOf(t, s))}">${esc(many ? E.seasonShort(s, nameOf(t, s)) : nameOf(t, s))}</button>`).join('')}
        </div>`
      : `<p class="season-solo">${esc(nameOf(t, seasons[0]))}</p>`;
    return `<section class="episodes" aria-labelledby="ep-title">
        <div class="episodes-head">
          <h2 class="shelf-title" id="ep-title">${tr('Épisodes')}</h2>
          ${picker}
          <span class="season-count" aria-live="polite">${seasonCount(t, cs)}</span>
          <div class="ep-actions">
            ${seasons.length > 1 ? `<button class="btn glass" type="button" data-random="season"${canShuffle(t, cs) ? '' : ' hidden'}>${tr('Cette saison au hasard')}</button>` : ''}
            <button class="btn glass" type="button" data-season-seen>${seasonButton(t, cs)}</button>
          </div>
        </div>
        <ul class="track ep-track" role="list" data-season="${cs}">${strip(t, cs)}</ul>
      </section>`;
  }

  /** Changing season slides the strip in the direction of travel; « À suivre » is brought into view. */
  const SWAP_MS = 1000;   // the slide (520 ms) plus its stagger

  function mount(view, t, signal) {
    let swapTimer = 0;
    signal?.addEventListener('abort', () => clearTimeout(swapTimer));
    const track = view.querySelector('.ep-track');
    if (!track) return;
    const count = view.querySelector('.season-count');
    // Brings « À suivre » to the start of the strip. On arrival and on a season change it is placed at once,
    // before anything shows (cards are still hidden by their entrance); after watching it glides there.
    // The entrance is staggered from the first card in view, not from episode 1.
    const reveal = (glide) => {
      const cards = [...track.children];
      const upNext = track.querySelector('.is-next');
      const first = Math.max(0, cards.indexOf(upNext));
      cards.forEach((li, i) => li.style.setProperty('--i', String(Math.max(0, i - first))));
      const pad = parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;   // the exact snap position
      const left = upNext ? Math.max(0, upNext.offsetLeft - track.offsetLeft - pad) : 0;
      const smooth = glide && !window.KinoSpring.reduced() && document.documentElement.dataset.motion !== 'off';
      track.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' });
    };
    reveal(false);
    // On a narrow screen the picker scrolls sideways: the chosen season is brought to its middle.
    const showPicked = () => {
      const bar = view.querySelector('.seasons'), b = bar?.querySelector('[aria-pressed="true"]');
      if (b) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2;
    };
    showPicked();
    // After watching, the strip, the counter and the main button follow where the viewer now is.
    let place = String(current(t).slice(0, 2));
    addEventListener('kino:progress', (e) => {
      if (e.detail.id !== t.id) return;
      const [cs, ce] = current(t);
      const play = view.querySelector('.detail [data-play]');
      if (play) {
        play.dataset.season = String(cs);
        play.dataset.ep = String(ce);
        play.lastChild.textContent = playLabel(t);
      }
      const again = view.querySelector('.detail [data-restart]');
      if (again) { again.hidden = !current(t)[2]; again.dataset.season = String(cs); again.dataset.ep = String(ce); }
      // Random play leaves the place alone: the season on screen stays then.
      if (place !== String([cs, ce])) view.querySelector(`[data-season-pick="${cs}"]`)?.click();
      place = String([cs, ce]);
      if (Number(track.dataset.season) === cs) { track.innerHTML = strip(t, cs); count.textContent = seasonCount(t, cs); reveal(true); }
    }, { signal });
    /** Draws the season on screen again where it is, the focus staying on the same button. */
    const redraw = () => {
      const shown = Number(track.dataset.season), id = document.activeElement?.dataset.epSeen, left = track.scrollLeft;
      track.classList.remove('is-swapping');
      track.innerHTML = strip(t, shown);
      track.scrollTo({ left, behavior: 'instant' });
      if (id) track.querySelector(`[data-ep-seen="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      count.textContent = seasonCount(t, shown);
      seasonSeen.textContent = seasonButton(t, shown);
    };
    const seasonSeen = view.querySelector('[data-season-seen]');
    let saving = false;
    async function change(list, on) {
      if (saving || !list.length) return;
      saving = true;
      try { await setSeen(t, list, on); }
      catch {
        window.KinoLive?.say(tr('Le serveur n’a pas enregistré ce changement. Réessaie dans un instant.'));
        await window.KinoLive?.load().then(() => dispatchEvent(new Event('kino:refreshed'))).catch(() => {});   // some may have gone through
        return;
      } finally { saving = false; }
      if (signal?.aborted) return;
      const [s, e] = current(t);
      const play = view.querySelector('.detail [data-play]');
      play.dataset.season = String(s);
      play.dataset.ep = String(e);
      play.lastChild.textContent = playLabel(t);
      const again = view.querySelector('.detail [data-restart]');
      if (again) again.hidden = true;
      redraw();
    }
    seasonSeen.addEventListener('click', () => {
      const shown = Number(track.dataset.season), on = !isSeasonSeen(t, shown);
      change(episodes(t, shown).filter((x) => (x.seen >= 1) !== on), on);
    }, { signal });
    track.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ep-seen]');
      if (b) change(all(t).filter((x) => x.id === b.dataset.epSeen), b.getAttribute('aria-pressed') !== 'true');
    }, { signal });
    view.querySelector('[data-random="all"]')?.addEventListener('click', () => window.KinoPlayer.open(t.id, { random: true }), { signal });
    const seasonRandom = view.querySelector('[data-random="season"]');
    seasonRandom?.addEventListener('click', () => window.KinoPlayer.open(t.id, { random: true, season: Number(track.dataset.season) }), { signal });
    view.querySelector('.seasons')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-season-pick]');
      if (!b) return;
      const from = Number(track.dataset.season), to = Number(b.dataset.seasonPick);
      if (from === to) return;
      view.querySelectorAll('[data-season-pick]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      showPicked();
      track.dataset.season = String(to);
      track.style.setProperty('--dir', to > from ? '1' : '-1');
      // Snapping is off while the cards slide in: the browser would follow them and cancel the slide.
      clearTimeout(swapTimer);
      track.style.scrollSnapType = 'none';
      track.classList.remove('is-swapping');
      void track.offsetWidth;   // restart the slide
      track.innerHTML = strip(t, to);
      track.classList.add('is-swapping');
      swapTimer = setTimeout(() => { track.style.scrollSnapType = ''; }, SWAP_MS);
      count.textContent = seasonCount(t, to);
      seasonSeen.textContent = seasonButton(t, to);
      if (seasonRandom) seasonRandom.hidden = !canShuffle(t, to);
      reveal(false);
    }, { signal });
  }

  window.KinoSeries = { all, nameOf, episodes, episode, current, next, previous, markPlayed, playLabel, canShuffle, section, mount };
})();
