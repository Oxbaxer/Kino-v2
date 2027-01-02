// Kino v2 mockup: the player. The « film » is the title's backdrop slowly moving; the point is the chrome:
// one floating glass dock, controls that fade away when you watch, a sheet for audio and subtitles.
// Opened « ensemble » (together.js), it shows who watches and says that a pause or a jump is for everybody.
// « Réduire » leaves the film in a corner of Kino (corner.css) and gives the page back to the viewer.
// Keys, taps and volume: player-input.js. Random play follows a queue (episodes.js).
// API: window.KinoPlayer = { open(id, { season, ep, together, random }), close(), shrink(), expand() }
(function () {
  'use strict';

  const { byId } = window.KinoData;
  const { backdrop, still, esc } = window.KinoArt;
  const SKIP_MS = 10000;  // « Passer le générique » stays this long by itself
  const UP_NEXT_S = 20;   // the next episode is offered this many seconds before the end
  const I = window.KinoPlayerInput;
  const root = document.getElementById('player');
  const IDLE_MS = 2600;
  const TRAILER_S = 150;     // a trailer's length in the mockup
  const SHOT_MS = 3200;     // a trailer cuts to another shot this often
  let state = null, generation=0;

  const clock = (s) => {
    s = Math.max(0, Math.round(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(r).padStart(2, '0')}`;
  };

  const ICON = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z"/></svg>',
    rw: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-family="system-ui">10</text></svg>',
    ff: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-family="system-ui">10</text></svg>',
    next: '<svg viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M5 5.5v13l9.5-6.5z"/><path d="M18.5 5v14" stroke-width="2.2"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M19 5.5v13L9.5 12z"/><path d="M5.5 5v14" stroke-width="2.2"/></svg>',
    corner: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="3"/><rect x="11" y="11" width="8" height="6" rx="1" fill="currentColor"/></svg>',
    full: '<svg viewBox="0 0 24 24"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>',
    float: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-8 8M10 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    subs: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 13h4M13 13h4M7 16h7"/></svg>',
  };

  function html(t, ep, after, together) {
    const art = state.extra ? still(t,1,state.extraIndex+5) : ep ? still(t, ep.season, ep.ep) : backdrop(t);
    const nextBtn = after ? `<button class="round" type="button" data-p="next" data-focus aria-label="${tr('Épisode suivant')}">${ICON.next}</button>` : '';
    const prevBtn = state.before ? `<button class="round" type="button" data-p="prev" data-focus aria-label="${tr('Épisode précédent')}">${ICON.prev}</button>` : '';
    const upNext = after ? `<div class="upnext glass" hidden>
        <img src="${still(t, after[0], after[1])}" alt="" width="640" height="360">
        <div><p class="upnext-label">${tr('Épisode suivant')}</p><p class="upnext-title">${esc(window.KinoSeries.nameOf(t, after[0]))} · ${tr('Épisode {x}',{x:after[1]})}</p>
        <p class="upnext-count" aria-live="polite"></p></div>
        <button class="btn glass glass--prime" type="button" data-p="next" data-focus>${tr('Lire maintenant')}</button>
      </div>` : '';
    const prefs = window.KinoPrefs.read();
    const ch = window.KinoChapters.layersHTML(state.chapters, t, ep, state.dur);
    const tracks = window.KinoPrefs.startTracks(prefs);
    return `${t.live?'<video playsinline class="film"></video><p class="stream-status" role="status">'+tr('Chargement…')+'</p>':`<div class="film" style="background-image:url('${art}')"></div>`}
      <div class="film-shade"></div>
      <div class="player-top">
        <button class="round glass" type="button" data-p="close" data-focus aria-label="${tr('Retour')}">${ICON.back}</button>
        <div class="player-title"><p>${state.extra ? tr('Supplément')+' · '+tr('Démonstration') : state.trailer ? tr('Bande-annonce') : ep ? esc(`${window.KinoSeries.nameOf(t, ep.season)} · ${tr('Épisode {ep}{x}',{ep:ep.ep,x:state.queue ? ' · '+tr('Lecture aléatoire') : ''})}`) : esc([t.by,window.KinoCollection.selected(t.id)?.name].filter(Boolean).join(' · '))}</p><h2>${esc(state.extra?.title || t.title)}</h2><div class="pause-info"></div>${state.sync?'<span class="sync-state" role="status">'+tr('Séance commune')+'</span>':''}</div>
        ${canCorner() || t.live ? `<div class="live-tools">
          ${canCorner() ? `<button class="round glass" type="button" data-p="corner" data-focus aria-label="${tr('Réduire dans un coin')}" title="${tr('Réduire dans un coin')}">${ICON.corner}</button>` : ''}
          ${t.live ? `<button class="round glass" type="button" data-focus data-p="full" aria-label="${tr('Plein écran')}">${ICON.full}</button>` : ''}</div>` : ''}
        ${state.trailer ? `<button class="btn glass player-watch" type="button" data-p="watch" data-focus>${ICON.play}${t.kind === 'serie' ? tr('Voir la série') : tr('Voir le film')}</button>` : ''}
        ${together ? window.KinoTogether.playerHTML(together) : ''}
      </div>
      <div class="corner-tools">
        <button class="corner-back" type="button" data-p="expand" data-focus aria-label="${tr('Revenir au film en grand')}"></button>
        <button class="round glass" type="button" data-p="toggle" data-focus aria-label="${tr('Pause')}">${ICON.pause}</button>
        ${t.live && document.pictureInPictureEnabled ? `<button class="round glass" type="button" data-p="pip" data-focus aria-label="${tr('Garder au-dessus des autres fenêtres')}" title="${tr('Garder au-dessus des autres fenêtres')}">${ICON.float}</button>` : ''}
        <button class="round glass" type="button" data-p="close" data-focus aria-label="${tr('Arrêter le film')}">${ICON.x}</button>
        <i class="corner-line"></i>
      </div>
      <p class="subtitle" aria-live="off" ${window.KinoPrefs.subtitleAttrs(prefs)}></p>
      ${together ? window.KinoTogether.layersHTML() : ''}
      ${window.KinoCast.layersHTML()}
      <div class="player-dock glass glass--refract">
        <div class="scrub" data-p="scrub" role="slider" tabindex="0" aria-label="${tr('Position')}" aria-valuemin="0">
          <div class="scrub-rail"><i class="scrub-buffer"></i><i class="scrub-fill"></i></div><span class="scrub-knob"></span>
          <span class="scrub-tip"></span>
          ${ch.marks}
        </div>
        <div class="dock-row">
          <div class="dock-start"><span class="time" data-el="now">0:00</span>${I.buttonHTML()}</div>
          <div class="dock-center">
            <button class="round" type="button" data-p="rw" data-focus aria-label="${tr('Reculer de 10 secondes')}">${ICON.rw}</button>
            <button class="round round--big" type="button" data-p="toggle" data-focus aria-label="${tr('Pause')}">${ICON.pause}</button>
            <button class="round" type="button" data-p="ff" data-focus aria-label="${tr('Avancer de 10 secondes')}">${ICON.ff}</button>
          </div>
          <div class="dock-end">
            <span class="time" data-el="end"></span>
            ${prevBtn}${nextBtn}
            ${(state.trailer || state.extra || !state.chapters.length) ? '' : window.KinoChapters.buttonHTML()}
            ${t.live&&!state.send?"":window.KinoCast.buttonHTML()}
            <button class="round" type="button" data-p="sheet" data-focus aria-label="${tr('Audio et sous-titres')}" aria-expanded="false">${ICON.subs}</button>
          </div>
        </div>
      </div>
      ${upNext}
      <button class="btn glass player-skip" type="button" data-p="skip" data-focus hidden></button>
      ${ch.sheet}
      ${t.live?'<div class="sheet glass live-sheet" hidden></div>':`<div class="sheet glass" hidden>
        <div><p class="ambiance-title">${tr('Audio')}</p>
          <div class="sheet-list" data-group="audio"><button type="button" data-focus aria-pressed="${tracks.audio === 'vf'}">${tr('Français')} · 5.1</button><button type="button" data-focus aria-pressed="${tracks.audio === 'vo'}">${tr('Version originale')} · Atmos</button></div></div>
        <div><p class="ambiance-title">${tr('Sous-titres')}</p>
          <div class="sheet-list" data-group="subs"><button type="button" data-focus aria-pressed="${tracks.subs === 'none'}">${tr('Aucun')}</button><button type="button" data-focus aria-pressed="${tracks.subs === 'fr'}">${tr('Français')}</button><button type="button" data-focus aria-pressed="false">${tr('Français')} · ${tr('forcés')}</button></div></div>
      </div>`}`;
  }

  const LINES = ['…', tr('Tu entends ?'), tr('Ce n’est que la pluie.'), tr('Non. Écoute mieux.'), tr('Il est déjà trop tard pour partir.'), tr('Alors restons.')];

  function render() {
    if (!state) return;
    const { pos, dur, playing } = state;
    const p = pos / dur;
    root.querySelector('.player-dock').style.setProperty('--pos', p.toFixed(4));
    root.querySelector('.corner-line').style.setProperty('--pos', p.toFixed(4));
    root.querySelector('[data-el="now"]').textContent = clock(pos);
    const end = new Date(Date.now() + (dur - pos) * 1000);
    root.querySelector('[data-el="end"]').textContent = tr('Fin à {x} h {x2}',{x:end.getHours(),x2:String(end.getMinutes()).padStart(2, '0')});
    const scrub = root.querySelector('.scrub');
    scrub.setAttribute('aria-valuemax', String(Math.round(dur)));
    scrub.setAttribute('aria-valuenow', String(Math.round(pos)));
    scrub.setAttribute('aria-valuetext', clock(pos));
    const toggles = root.querySelectorAll('[data-p="toggle"]');
    if (state.lastPlaying !== playing) {
      toggles.forEach((b) => { b.innerHTML = playing ? ICON.pause : ICON.play; });
      state.lastPlaying = playing;
      state.stamp = null;
    }
    toggles.forEach((b) => b.setAttribute('aria-label', playing ? tr('Pause') : tr('Lecture')));
    root.classList.toggle('is-paused', !playing);
    // On another screen, the subtitles show there, not here.
    if (!state.t.live) {
    const subsOn = !window.KinoCast.active() && root.querySelector('[data-group="subs"] [aria-pressed="true"]')?.textContent !== tr('Aucun');
    root.querySelector('.subtitle').textContent = subsOn ? LINES[Math.floor(pos / 4) % LINES.length] : '';
    root.querySelector('.subtitle').hidden = !subsOn;
    }
    if (!playing) {
      const chapter = window.KinoChapters.at(state.chapters, pos);
      root.querySelector('.pause-info').textContent = window.KinoCinema.pauseInfo(chapter, dur - pos, state.trailer || state.extra);
    }
  }

  function tick(now) {
    if (!state) return;
    if(state.media?.remote(now)){
      // The receiver owns the playback clock.
    }else if(state.media){
      const v=state.media.video;
      state.pos=v.readyState?v.currentTime:state.pos;
      state.playing=!v.paused;
    }else if (state.playing) state.pos = Math.min(state.dur, state.pos + (now - state.last) / 1000);
    if (state.scrub != null) state.pos = state.scrub;   // the bar is held: the film waits for the finger to lift
    state.last = now;
    if (state.corner && ended() && !(state.after && window.KinoPrefs.read().autoNext)) { close(); return; }   // over: the corner is given back
    if (state.extra && state.pos >= state.dur && state.playing) {
      state.playing=false;
      wake();
    }
    if (state.trailer && state.pos >= state.dur && state.playing) {   // the trailer ends: offer the film
      state.playing = false;
      root.classList.add('is-trailer-end');
      wake();
      root.querySelector('[data-p="watch"]').focus({ preventScroll: true });
    }
    if (state.media) chain();
    else if (state.playing && state.after && state.pos >= state.dur) {
      if (window.KinoPrefs.read().autoNext) return playNext();
      if (state.playing) { state.playing = false; wake(); }   // the profile chooses: stop at the end, the card stays
    }
    // The scrubber moves continuously. Text and controls only change on a time boundary.
    const stamp = state.playing ? Math.floor(state.pos * 2) : Math.floor(Date.now() / 1000);
    if (state.stamp !== stamp || state.playing !== state.lastPlaying) {
      state.stamp = stamp;
      render();
      paintUpNext();
      paintSkip();
    } else if (state.playing) {
      root.querySelector('.player-dock').style.setProperty('--pos', (state.pos / state.dur).toFixed(5));
    }
    state.raf = requestAnimationFrame(tick);
  }

  /** Controls show on any movement and fade away while the film plays (never while a sheet is open). */
  function wake() {
    if (!state) return;
    root.classList.remove('is-idle');
    clearTimeout(state.idle);
    if (state.corner) return;
    state.idle = setTimeout(() => {
      if (state?.playing && !openLayer()) { root.classList.add('is-idle'); state.peek = false; }
    }, IDLE_MS);
  }

  function seekBy(s) {
    state.pos = Math.min(state.dur, Math.max(0, state.pos + s));
    state.media?.seek(state.pos);
    if (state.previews && !root.classList.contains('is-corner')) window.KinoChapters.look(root, state, state.pos, 1500);
    else flash(s > 0 ? '+10 s' : '−10 s');
    state.say?.(s > 0 ? tr('Tout le monde avance de 10 s') : tr('Tout le monde recule de 10 s'));
    render();
  }
  const setVolume = (change) => !root.classList.contains('is-casting') && flash(I.volume(root, state.media?.video, change));
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (root.requestFullscreen) root.requestFullscreen().catch(() => flash(tr('Plein écran indisponible')));
    else state.media?.video.webkitEnterFullscreen?.();
  }
  function flash(text) {
    const tip = root.querySelector('.scrub-tip');
    tip.textContent = text;
    tip.classList.remove('is-on'); void tip.offsetWidth; tip.classList.add('is-on');
  }

  let rootBound = false;
  /** Listeners on the player itself are added once; those on its inner parts with each film or episode. */
  function bind() {
    if (!rootBound) bindRoot();
    bindParts();
  }

  function bindRoot() {
    rootBound = true;
    root.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') wake(); });
    root.addEventListener('pointerdown', (e) => {   // before the tap wakes the controls: were they hidden?
      if (!state) return;
      state.pointer = e.pointerType;
      state.wasIdle = root.classList.contains('is-idle');
    }, true);
    root.addEventListener('dblclick', (e) => { if (state && !state.corner && state.pointer === 'mouse' && e.target.closest('.film, .film-shade')) fullscreen(); });
    root.addEventListener('input', (e) => { if (e.target.matches('[data-volume]')) setVolume({ to: e.target.value / 100 }); });
    root.addEventListener('click', (e) => {
      if (!state) return;
      const b = e.target.closest('[data-p]');
      if (b?.dataset.p === 'expand') { expand(); return; }
      wake();
      const c = e.target.closest('[data-cast]');
      if (c) { window.KinoCast.choose(root, c.dataset.cast); render(); return; }
      if (e.target.closest('.cast-sheet, .chapters-sheet')) return;
      if (!b) { if (e.target.closest('.film, .film-shade')) { if (state.pointer === 'touch') onTap(e); else toggle(); } return; }
      const act = b.dataset.p;
      if (act === 'full') fullscreen();
      if (act === 'mute') setVolume('mute');
      if (act === 'retry') { state.media.retry(); root.querySelector('.player-dock [data-p="toggle"]').focus({ preventScroll: true }); }
      if(act==='pip')state.media.video.requestPictureInPicture().catch(()=>flash(tr('Réduction indisponible')));
      if (act === 'corner') shrink();
      if (act === 'close') close();
      if (act === 'toggle') toggle();
      if (act === 'skip') skip();
      if (act === 'rw') seekBy(-10);
      if (act === 'ff') seekBy(10);
      if (act === 'sheet') toggleSheet();
      if (act === 'cast') window.KinoCast.toggle(root);
      if (act === 'chapters') window.KinoChapters.toggle(root, undefined, window.KinoChapters.at(state.chapters, state.pos));
      if (act === 'next') playNext();
      if (act === 'prev') playPrevious();
      if (act === 'watch') watchFull();
    });
  }

  /** A finger on the picture: one tap shows or hides the controls, two on a side jump ten seconds. */
  function onTap(e) {
    clearTimeout(state.tapTimer);
    const hide = !state.wasIdle;
    state.tap = I.tap(state.tap, { at: e.timeStamp, x: e.clientX, width: innerWidth });
    if (state.tap.jump) { seekBy(state.tap.jump); return; }
    if (!hide) return;
    state.tapTimer = setTimeout(() => { if (state?.playing && !openLayer()) root.classList.add('is-idle'); }, 300);
  }

  function bindParts() {
    window.KinoChapters.mount(root, () => state, (s) => {
      state.pos = s;
      state.media?.seek(s);
      flash(window.KinoChapters.at(state.chapters, s).name);
      state.say?.(tr('Tout le monde change de chapitre'));
      render();
    });
    root.querySelectorAll('.sheet-list').forEach((g) => g.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      g.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      render();
    }));
    const scrub = root.querySelector('.scrub');
    const seekTo = (e) => {
      const r = scrub.getBoundingClientRect();
      state.pos = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * state.dur;
      if (state.media) state.scrub = state.pos;
      render();
    };
    scrub.addEventListener('pointerdown', (e) => {
      scrub.setPointerCapture(e.pointerId); root.classList.add('is-scrubbing'); seekTo(e);
      const move = (ev) => seekTo(ev);
      const up = () => {
        root.classList.remove('is-scrubbing');
        for (const type of ['pointermove', 'pointerup', 'pointercancel']) scrub.removeEventListener(type, type === 'pointermove' ? move : up);
        if (state?.scrub == null) return;
        const to = state.scrub;
        state.scrub = null;
        state.media.seek(to);   // once, where the finger lifts: each jump may start a new conversion on the server
      };
      scrub.addEventListener('pointermove', move); scrub.addEventListener('pointerup', up); scrub.addEventListener('pointercancel', up);
    });
    scrub.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.stopPropagation(); e.preventDefault(); seekBy(e.key === 'ArrowLeft' ? -10 : 10); }
    });
  }

  const openLayer = () => root.querySelector('.sheet:not([hidden]), .cast-sheet:not([hidden]), .chapters-sheet:not([hidden])');

  function toggle() {
    if(state.media){state.media.toggle();wake();return;}
    if (state.extra && !state.playing && state.pos >= state.dur) state.pos = 0;
    state.playing = !state.playing;
    state.say?.(state.playing ? tr('Lecture reprise pour tout le monde') : tr('Pause pour tout le monde'));
    wake();
    render();
  }
  // ---------- « Réduire »: the film in a corner, the page usable again ----------
  /** A film or an episode watched here, alone, on a computer or a phone. */
  const canCorner = () => !state.trailer && !state.extra && !state.together && !state.sync && document.documentElement.dataset.screen !== 'tv';
  const ended = () => I.over(state);

  /** An episode of the server is over: the next one starts, or the player waits for a choice. */
  function chain() {
    if (state?.media && state.after && (!state.media.casting() || state.media.chromecast()) && ended() && window.KinoPrefs.read().autoNext) playNext();
  }

  /** Everything but the player: out of reach while it fills the screen. */
  function hold(on) {
    document.documentElement.classList.toggle('player-open', on);
    root.setAttribute('aria-modal', String(on));
    if (on) {
      document.querySelectorAll('body > :not(#player):not(.grain):not(script):not(svg)').forEach((el) => { el.inert = true; });
      document.addEventListener('keydown', onKey, true);
    } else {
      document.querySelectorAll('body > [inert]').forEach((el) => { el.inert = false; });
      document.removeEventListener('keydown', onKey, true);
    }
  }
  /** Runs `change`, then lets the window travel from where it was to where it is. */
  function travel(change) {
    const a = root.getBoundingClientRect();
    change();
    if (window.KinoSpring.reduced()) return;
    const b = root.getBoundingClientRect();
    root.animate([{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` },
      { transformOrigin: '0 0', transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
  function shrink() {
    if (!state || state.corner || !canCorner() || window.KinoCast.active() || (state.media && !state.media.canShrink())) return;
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    root.querySelectorAll('.sheet, .cast-sheet, .chapters-sheet').forEach((s) => { s.hidden = true; });
    state.corner = true;
    clearTimeout(state.idle);
    travel(() => { root.classList.remove('is-idle'); root.classList.add('is-corner'); });
    hold(false);
    (state.back?.isConnected ? state.back : document.getElementById('view')).focus({ preventScroll: true });
  }
  function expand() {
    if (!state?.corner) return;
    state.corner = false;
    travel(() => root.classList.remove('is-corner'));
    hold(true);
    root.querySelector('.player-dock [data-p="toggle"]').focus({ preventScroll: true });
    render();
    wake();
  }

  function toggleSheet() {
    const sheet = root.querySelector('.sheet');
    sheet.hidden = !sheet.hidden;
    root.querySelector('[data-p="sheet"]').setAttribute('aria-expanded', String(!sheet.hidden));
    if (!sheet.hidden) sheet.querySelector('[aria-pressed="true"]')?.focus();
    else root.querySelector('[data-p="sheet"]').focus();
    wake();
  }

  function onKey(e) {
    if (!state) return;
    const idle = root.classList.contains('is-idle') && !root.classList.contains('is-casting');   // while casting the controls stay
    const offered = idle && e.key === 'Enter' && !root.querySelector('.player-skip').hidden && root.classList.contains('is-skip-new');
    wake();
    if (offered) { e.preventDefault(); skip(); return; }   // the only thing on screen
    if (e.target.matches?.('input') && e.key.startsWith('Arrow')) { e.stopPropagation(); return; }   // the volume slider
    if (e.key === 'Escape' || e.key === 'Backspace') {
      e.preventDefault();
      const sheet = root.querySelector('.sheet');
      const cast = root.querySelector('.cast-sheet');
      const chapters = root.querySelector('.chapters-sheet');
      if (!chapters.hidden) { window.KinoChapters.toggle(root, false); root.querySelector('[data-p="chapters"]').focus(); } else if (!cast.hidden) { window.KinoCast.toggle(root, false); root.querySelector('[data-p="cast"]').focus(); } else if (!sheet.hidden) toggleSheet(); else close();
    } else if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && perform(I.action(e.key, idle || state.peek && /Arrow(Left|Right)/.test(e.key)), idle)) e.preventDefault();
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && !root.classList.contains('is-casting')) shortcut(e.key.toLowerCase());
  }

  /** An action of player-input.js; true when it was one. */
  function perform(act, idle) {
    if (act !== 'rw' && act !== 'ff') state.peek = false;
    if (!act) return false;
    if (act === 'rw' || act === 'ff') { state.peek = idle || state.peek; seekBy(act === 'rw' ? -10 : 10); }
    if (act === 'toggle' || (act === 'play' && !state.playing) || (act === 'pause' && state.playing)) toggle();
    if (act === 'show') root.querySelector('.player-dock [data-p="toggle"]').focus({ preventScroll: true });
    if (act === 'next' && state.after) playNext();
    if (act === 'prev' && state.before) playPrevious();
    if (act === 'full') fullscreen();
    if (act === 'close') close();
    if (act === 'sheet' && !state.media?.casting()) toggleSheet();
    if (act === 'mute') setVolume('mute');
    if (act === 'louder' || act === 'quieter') setVolume({ by: act === 'louder' ? 0.05 : -0.05 });
    return true;
  }

  /** I: the film in a corner. S: past the opening. N and P: next and previous episode. C: subtitles on or off. G and H: subtitles earlier or later. */
  function shortcut(key) {
    if (key === 'i') shrink();
    if (key === 's') skip();
    if (key === 'n' && state.after) playNext();
    if (key === 'p' && state.before) playPrevious();
    if (key === 'c') flash(state.media ? state.media.subtitles() : demoSubtitles());
    if ((key === 'g' || key === 'h') && state.media) flash(state.media.shift(key === 'g' ? -0.5 : 0.5));
  }
  function demoSubtitles() {
    const list = [...root.querySelectorAll('[data-group="subs"] button')];
    if (!list.length) return '';
    const off = list[0].getAttribute('aria-pressed') !== 'true';
    list.forEach((b, i) => b.setAttribute('aria-pressed', String(i === (off ? 0 : 1))));
    render();
    return off ? tr('Sans sous-titres') : tr('Sous-titres : Français');
  }

  /** The countdown card for the next episode, in the last seconds of an episode (hidden while paused). */
  function paintUpNext() {
    const card = root.querySelector('.upnext');
    if (!card) return;
    const left = Math.max(0, Math.ceil(state.dur - state.pos));
    const atEnd = ended();
    const elsewhere = state.media?.casting() && !state.media.chromecast();   // a Kino television shows its own card
    const show = !elsewhere && left <= UP_NEXT_S && (state.playing || atEnd);
    if (card.hidden === show) { card.hidden = !show; if (show) wake(); }
    if (show) card.querySelector('.upnext-count').textContent = window.KinoPrefs.read().autoNext ? tr('Dans {left} s',{left}) : (atEnd ? tr('À toi de choisir') : tr('Encore {left} s',{left}));
  }

  /** « Passer le générique », or the next episode once the credits roll: a few seconds by itself, then with the controls. */
  function paintSkip() {
    const b = root.querySelector('.player-skip');
    const elsewhere = state.media?.casting() && !state.media.chromecast();
    const offer = !elsewhere && state.scrub == null && window.KinoSkips.at(state.skips, state.pos);
    const now = offer && !(offer.kind === 'next' && !root.querySelector('.upnext').hidden) ? offer : null;
    if (now === state.offer) return;
    state.offer = now;
    const focused = document.activeElement === b;
    if (now) b.textContent = now.label;
    b.hidden = !now;
    root.classList.toggle('is-skip-new', Boolean(now));
    clearTimeout(state.skipTimer);
    if (now) { const mine = state; state.skipTimer = setTimeout(() => { if (state === mine) root.classList.remove('is-skip-new'); }, SKIP_MS); }
    else if (focused) root.querySelector('.player-dock [data-p="toggle"]').focus({ preventScroll: true });
  }
  function skip() {
    const o = state.offer;
    if (!o) return;
    if (o.kind === 'next') { playNext(); return; }
    state.pos = o.to;
    state.media?.seek(o.to);
    state.say?.(o.label);
    render();
    paintSkip();
  }

  function saveProgress() {
    if(state?.media)return;
    if (state?.ep && !state.queue) window.KinoSeries.markPlayed(state.t, state.ep.season, state.ep.ep, state.pos / state.dur);
    if (state?.ep) dispatchEvent(new CustomEvent('kino:progress', { detail: { id: state.t.id } }));
  }

  const moved = (by) => state.queue && { ...state.queue, at: state.queue.at + by };

  function playNext() {
    if (!state?.after || state.switchTimer) return;
    const { t, back, after, together, corner } = state;
    if(state.media){
      if(state.switching)return;
      state.switching=true;
      state.media.close({next:true});
      if(state.copy){const n=window.KinoCopies.next(state.copy);open(n.filmId,{copy:n,back,corner});return;}
      open(t.id,{season:after[0],ep:after[1],restart:true,back,corner,queue:moved(1)});
      return;
    }
    state.pos = state.dur;
    saveProgress();
    cancelAnimationFrame(state.raf);
    clearTimeout(state.idle);
    root.classList.add('is-switching');
    state.switchTimer = setTimeout(() => { root.classList.remove('is-switching'); start(t, { season: after[0], ep: after[1], together, corner: state.corner, queue: moved(1) }, back); }, 280);
  }

  function playPrevious() {
    if (!state?.before || state.switchTimer || state.switching) return;
    const { t, back, before, together } = state;
    if (state.media) {
      state.switching = true;
      state.media.close({ next: true });
      open(t.id, { season: before[0], ep: before[1], restart: true, back, queue: moved(-1) });
      return;
    }
    cancelAnimationFrame(state.raf);
    clearTimeout(state.idle);
    start(t, { season: before[0], ep: before[1], together, queue: moved(-1) }, back);
  }

  /** From a trailer to the film (or series) itself. */
  function watchFull() {
    if (state.switchTimer) return;
    const { t, back } = state;
    stopShots();
    cancelAnimationFrame(state.raf);
    clearTimeout(state.idle);
    root.classList.add('is-switching');
    state.switchTimer = setTimeout(() => { root.classList.remove('is-switching', 'is-trailer-end'); start(t, {}, back); }, 280);
  }

  /** A trailer cuts from shot to shot (stills of the title, in the mockup). */
  function startShots() {
    let n = 0;
    state.shots = setInterval(() => {
      if (!state?.playing) return;
      const film = root.querySelector('.film');
      n += 1;
      film.classList.add('is-cut');
      state.cutTimer = setTimeout(() => { film.style.backgroundImage = `url('${still(state.t, 1 + (n % 3), n + 20)}')`; film.classList.remove('is-cut'); }, 160);
    }, SHOT_MS);
  }
  const stopShots = () => { clearInterval(state?.shots); clearTimeout(state?.cutTimer); };

  async function open(id, opts = {}) {
    if(typeof id==='object'&&window.KinoLive){
      const target=window.KinoSharing.resolve(id.id);
      if(!target)return;
      Object.assign(opts,target);
      id=target.id;
    }
    const far = !opts.copy && window.KinoLive && window.KinoFar?.parse(id);
    // A title of another Kino: what is known of it may be old, or only its card.
    if (far && !opts.restart && !(await window.KinoOthers.ready(id))) return;
    const t = opts.copy?window.KinoCopies.film(opts.copy):byId(id);
    if (!t) return;
    if (opts.random && t.kind === 'serie') {
      const queue = window.KinoEpisodes.queue(opts.season == null ? window.KinoSeries.all(t) : window.KinoSeries.episodes(t, opts.season));
      if (!queue.list.length) return;
      opts = { ...opts, random: false, queue, season: queue.list[0][0], ep: queue.list[0][1], restart: true };
    }
    const back=opts.back||document.activeElement;
    // Asked again for what plays in the corner: it simply comes back.
    if (state?.corner && !opts.corner && state.t.id === t.id && !opts.restart && !opts.trailer && opts.extra == null && !opts.together && !opts.group && opts.startAt == null
      && !opts.queue && (!state.ep || opts.season == null || (state.ep.season === opts.season && state.ep.ep === opts.ep))) { expand(); return; }
    if (state && !t.live) leaveCurrent();
    if(t.live){
      if(!window.KinoLive.access?.play)return;
      const seq=++generation;
      const ep=t.kind==='serie'?(opts.season!=null?window.KinoSeries.episode(t,opts.season,opts.ep):window.KinoSeries.episode(t,...window.KinoSeries.current(t))):null;
      const native=window.KinoNativePlayer;
      if(native?.takes(opts)&&(ep||t.kind!=='serie')){   // inside the Android app
        if(state)close();
        native.open(t,ep,opts,back);
        return;
      }
      native?.leave();
      try{
        if(t.kind==='serie'&&!ep)throw Error();
        opts.stream=opts.copy?await window.KinoCopies.local(opts.copy):await window.KinoLiveMedia.prepare(t,ep,opts.restart,opts);
        if(seq!==generation){window.KinoLiveMedia.stop(opts.stream.info);return;}
        if(state)leaveCurrent();
        root.classList.remove('is-leaving');
      }catch(e){
        if(opts.group)window.KinoSync.leave();
        if(state)close();
        const p=document.createElement('p');
        p.className='live-message btn glass';p.setAttribute('role','alert');
        p.textContent=e?.far||tr('Ce titre est indisponible. Réessaie dans un instant.');
        document.body.append(p);setTimeout(()=>p.remove(),4000);return;
      }
    }
    start(t, opts, back);
    if (!state.corner) hold(true);
  }

  /** Another title takes the player: the one playing stops where it is. */
  function leaveCurrent() {
    saveProgress();
    stopShots();
    clearTimeout(state.idle);
    clearTimeout(state.switchTimer);
    cancelAnimationFrame(state.raf);
    state.media?.close();
  }

  /** Puts a film, or one episode of a series, on screen (also used to chain to the next episode). */
  function start(t, opts, back) {
    const S = window.KinoSeries;
    let ep = null, dur = t.mins * 60, pos = window.KinoData.progressOf(t) * dur, after = null, before = null;
    if (t.kind === 'serie') {
      const [s, e] = opts.season!=null ? [opts.season, opts.ep] : S.current(t);
      ep = S.episode(t, s, e);
      dur = ep.mins * 60;
      pos = ep.seen < 1 && !opts.restart ? ep.seen * dur : 0;
      after = opts.group?null:S.next(t, s, e);
      before = opts.group||opts.trailer?null:S.previous(t, s, e);
    }
    if (opts.queue) { after = opts.queue.list[opts.queue.at + 1] || null; before = opts.queue.list[opts.queue.at - 1] || null; }
    const extra = window.KinoCollection.bonus(t.id,opts.extra);
    if (extra) { ep=null; dur=extra.seconds; pos=0; after=null; }
    if (opts.copy) { const n = window.KinoCopies.next(opts.copy); if (n) after = [n.series.season, n.series.number]; }   // the next one kept on this device
    if (opts.trailer) { ep = null; dur = TRAILER_S; pos = 0; after = null; }
    const together = opts.together?.length ? opts.together : null;
    window.KinoPreviews.clear();
    root.classList.remove('is-skip-new');
    state = { skips: [], offer: null, scrub: null, t, ep, after, before, queue: opts.queue, dur, pos, extra, extraIndex:opts.extra, playing: true, last: performance.now(), raf: 0, idle: 0, back, together, say: null, trailer: Boolean(opts.trailer), shots: 0,
      chapters: extra ? [{n:1,at:0,name:extra.title}] : opts.trailer ? [{ n: 1, at: 0, name: tr('Bande-annonce') }] : window.KinoChapters.of(dur, t.kind) };
    if(t.live){
      state.sync=opts.group;
      state.send=!opts.copy&&!opts.group&&window.KinoSharing.flags().cast;
      state.stream=opts.stream;
      state.copy=opts.copy;
      state.dur=opts.stream.info.durationTicks/1e7 || (ep||t).seconds;
      state.pos=opts.stream.pos;
      state.chapters=opts.stream.chapters;
      state.previews=opts.stream.previews;
      state.skips=window.KinoSkips.ranges(state.chapters,state.dur,Boolean(after),opts.stream.segments);
    }
    state.corner = Boolean(opts.corner);
    root.classList.toggle('is-corner', state.corner);
    root.innerHTML = html(t, ep, after, together);
    if(t.live){
      state.media=window.KinoLiveMedia.mount(root,state,wake,render);
      state.media.video.addEventListener('ended',chain);   // frames stop in a hidden tab, not this
    }
    root.hidden = false;
    I.volume(root, state.media?.video);
    bind();
    if (together) state.say = window.KinoTogether.mount(root, together);
    const castOn = window.KinoCast.active();
    if (castOn) window.KinoCast.choose(root, castOn.id);   // the next episode stays on the same screen
    render();
    if (!state.corner) root.querySelector('.player-dock [data-p="toggle"]').focus({ preventScroll: true });
    if (state.trailer || state.extra) startShots();
    state.raf = requestAnimationFrame(tick);
    wake();
  }

  function close() {
    generation++;
    if (!state) return;
    const corner = state.corner;
    if(state.media){
      if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});
      const done=state.media.close();
      if(state.stream.info.mode!=='local')Promise.resolve(done).then(()=>window.KinoLive.load()).then(()=>{
        // The viewer was already reading a page: it is not drawn again under their eyes.
        if(!state&&!(corner&&scrollY>0))dispatchEvent(new Event('kino:refreshed'));
      }).catch(()=>{});
    }
    cancelAnimationFrame(state.raf);
    clearTimeout(state.idle);
    stopShots();
    clearTimeout(state.switchTimer);
    root.classList.remove('is-trailer-end', 'is-switching');
    window.KinoTogether.stop();
    window.KinoCast.stop();
    root.classList.remove('is-casting');
    saveProgress();
    const back = corner ? (root.contains(document.activeElement) ? document.getElementById('view') : null) : state.back;
    state = null;
    if (!corner) hold(false);
    root.classList.add('is-leaving');
    setTimeout(() => {
      if(state)return;
      root.hidden = true;
      root.classList.remove('is-leaving', 'is-idle', 'is-paused', 'is-corner');
      root.innerHTML = '';
      if (back?.isConnected) back.focus({ preventScroll: true });
    }, 260);
  }

  function control({command,seekTicks}){
    if(window.KinoNativePlayer?.control({command,seekTicks}))return;
    if(!state?.media||state.sync||state.stream.info.mode==='local')return;
    if(command==='Stop')close();
    else if(command==='Seek')state.media.seek(seekTicks/1e7);
    else if(command==='PlayPause'||(command==='Pause'&&state.playing)||(command==='Unpause'&&!state.playing))toggle();
  }
  window.KinoPlayer = { open, close, control, shrink, expand };
})();
