// Kino v2 mockup: « Que regarder ce soir ? ». Three questions, one at a time (how much time, what mood, something
// new or a film already loved), then one title with the reasons it was picked, « Lancer » and « Une autre idée ».
// Reads the catalogue, the profile's rights, what it has seen and its journal; writes nothing.
// API: window.KinoTonight = { banner(), open(back), suggest(titles, answers, seen, loved) }
(function () {
  'use strict';

  const { esc, poster, backdrop } = window.KinoArt;
  const LOVED_STARS = 4;
  const TIME = { short: 90, medium: 150, long: Infinity };
  const MOODS = {
    rire: { label: 'Rire', genres: ['Comédie', 'Animation'] },
    frisson: { label: 'Frissonner', genres: ['Thriller', 'Mystère'] },
    emotion: { label: 'Être ému', genres: ['Drame', 'Romance'] },
    voyage: { label: 'Voyager', genres: ['Science-fiction', 'Aventure', 'Fantastique'] },
    surprise: { label: 'Surprends-moi', genres: [] },
  };
  const QUESTIONS = [
    { key: 'time', title: 'Combien de temps as-tu ?', options: [['short', 'Moins d’1 h 30'], ['medium', 'Jusqu’à 2 h 30'], ['long', 'Toute la soirée']] },
    { key: 'mood', title: 'Envie de quoi ?', options: Object.entries(MOODS).map(([k, m]) => [k, m.label]) },
    { key: 'fresh', title: 'Plutôt…', options: [['new', 'Quelque chose de nouveau'], ['again', 'Un film que j’ai aimé'], ['any', 'Peu importe']] },
  ];

  /** Titles that fit the answers, best first, each with its reasons. A series counts one episode. Pure. */
  function suggest(titles, answers, seen, loved) {
    const limit = TIME[answers.time] ?? Infinity;
    const genres = MOODS[answers.mood]?.genres || [];
    return titles
      .filter((t) => t.mins <= limit)
      .filter((t) => answers.fresh !== 'new' || !seen.has(t.id))
      .filter((t) => answers.fresh !== 'again' || loved.has(t.id))
      .map((t) => {
        const match = t.genres.filter((g) => genres.includes(g));
        const score = (genres.length ? match.length * 10 : 5) + (seen.has(t.id) ? 0 : 2) + (loved.has(t.id) ? 3 : 0) + (t.kind === 'film' ? 1 : 0);   // an evening favours a whole film
        return { t, match, score };
      })
      .filter((x) => !genres.length || x.match.length)
      .sort((a, b) => b.score - a.score || a.t.mins - b.t.mins);
  }

  const hm = (mins) => (mins >= 60 ? `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')}` : `${mins} min`);
  function endsAt(mins) {
    const d = new Date(Date.now() + mins * 60000);
    return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function reasons(x, answers, seen, loved) {
    const t = x.t;
    const r = [t.kind === 'serie' ? `Un épisode de ${hm(t.mins)} : fini à ${endsAt(t.mins)}` : `${hm(t.mins)} : fini à ${endsAt(t.mins)}`];
    if (x.match.length) r.push(`${x.match.join(' et ')}, pour ${MOODS[answers.mood].label.toLowerCase()}`);
    if (loved.has(t.id)) r.push('Tu l’as aimé, d’après ton journal');
    else if (!seen.has(t.id)) r.push('Tu ne l’as pas encore vu');
    return r;
  }

  function banner() {
    return `<section class="tonight-banner glass" aria-labelledby="tonight-title">
        <div><h2 class="tonight-banner-title" id="tonight-title">Pas d’idée pour ce soir ?</h2>
          <p class="admin-sub">Trois questions, une suggestion.</p></div>
        <button class="btn glass glass--prime" type="button" data-tonight data-focus>Choisir pour moi</button>
      </section>`;
  }

  // ---------- The sheet ----------
  let dialog = null;
  let state = null;

  function ensureDialog() {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.className = 'ask tonight glass';
    dialog.setAttribute('aria-labelledby', 'tonight-q');
    document.body.append(dialog);
    dialog.addEventListener('click', onClick);
    dialog.addEventListener('close', () => { if (dialog.back?.isConnected) dialog.back.focus({ preventScroll: true }); });
  }

  function profileSets() {
    const seen = new Set(window.KinoData.titles.filter((t) => window.KinoFilm.isSeen(t.id)).map((t) => t.id));
    const loved = new Set(window.KinoJournal.entries().filter((e) => e.stars >= LOVED_STARS).map((e) => e.id));
    return { seen, loved };
  }

  const closeBtn = `<button class="round glass ask-close" type="button" data-close data-focus aria-label="Fermer">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;

  function questionHTML() {
    const q = QUESTIONS[state.step];
    return `${closeBtn}<div class="together-body tonight-step" data-step="${state.step}">
        <p class="eyebrow"><span>Ce soir · ${state.step + 1} sur ${QUESTIONS.length}</span></p>
        <h2 class="together-title" id="tonight-q">${q.title}</h2>
        <div class="tonight-options">${q.options.map(([v, l]) => `<button type="button" class="tonight-option" data-answer="${v}" data-focus aria-pressed="${state.answers[q.key] === v}">${esc(l)}</button>`).join('')}</div>
        ${state.step ? '<button class="link-btn" type="button" data-prev data-focus>‹ Question précédente</button>' : ''}
      </div>`;
  }

  function resultHTML() {
    const x = state.list[state.at];
    if (!x) {
      return `${closeBtn}<div class="together-body tonight-step">
          <p class="eyebrow"><span>Ce soir</span></p>
          <h2 class="together-title" id="tonight-q">Rien ne correspond</h2>
          <p class="together-note">Avec ces réponses, aucun titre ne va. Essaie avec plus de temps ou « Surprends-moi ».</p>
          <div class="actions"><button class="btn glass glass--prime" type="button" data-restart data-focus>Recommencer</button></div>
        </div>`;
    }
    const t = x.t;
    const more = state.list.length - state.at - 1;
    return `${closeBtn}<div class="ask-art" style="background-image:url('${backdrop(t)}')"></div>
      <div class="together-body tonight-result tonight-step">
        <img class="tonight-poster" src="${poster(t)}" alt="" width="400" height="600">
        <div class="tonight-copy">
          <p class="eyebrow"><span>Ce soir, pourquoi pas</span></p>
          <h2 class="together-title" id="tonight-q">${esc(t.title)}</h2>
          <p class="admin-sub">${esc(t.by)} · ${t.year}</p>
          <ul class="tonight-reasons">${reasons(x, state.answers, state.seen, state.loved).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
          <div class="actions">
            <button class="btn glass glass--prime" type="button" data-launch="${t.id}" data-focus>Lancer</button>
            <a class="btn glass" href="#/titre/${t.id}" data-sheet-link data-focus>Voir la fiche</a>
            ${more > 0 ? `<button class="btn glass" type="button" data-another data-focus>Une autre idée</button>` : ''}
          </div>
          <button class="link-btn" type="button" data-restart data-focus>Recommencer</button>
        </div>
      </div>`;
  }

  function paint() {
    dialog.innerHTML = state.step < QUESTIONS.length ? questionHTML() : resultHTML();
    const first = dialog.querySelector('[aria-pressed="true"]') || dialog.querySelector('.tonight-option, [data-launch], [data-restart]');
    first?.focus({ preventScroll: true });
  }

  function finish() {
    const { seen, loved } = profileSets();
    const titles = window.KinoData.titles.filter(window.KinoRights.allowed);
    state = { ...state, seen, loved, list: suggest(titles, state.answers, seen, loved), at: 0 };
  }

  function onClick(e) {
    if (e.target === dialog || e.target.closest('[data-close]')) { dialog.close(); return; }
    const a = e.target.closest('[data-answer]');
    if (a) {
      const q = QUESTIONS[state.step];
      state = { ...state, answers: { ...state.answers, [q.key]: a.dataset.answer }, step: state.step + 1 };
      if (state.step === QUESTIONS.length) finish();
      paint();
      return;
    }
    if (e.target.closest('[data-prev]')) { state = { ...state, step: state.step - 1 }; paint(); return; }
    if (e.target.closest('[data-another]')) { state = { ...state, at: state.at + 1 }; paint(); return; }
    if (e.target.closest('[data-restart]')) { state = { step: 0, answers: {} }; paint(); return; }
    if (e.target.closest('[data-sheet-link]')) { dialog.back = null; dialog.close(); return; }
    const launch = e.target.closest('[data-launch]');
    if (launch) {
      dialog.close();
      window.KinoPlayer.open(launch.dataset.launch);
    }
  }

  function open(back) {
    ensureDialog();
    dialog.back = back;
    state = { step: 0, answers: {} };
    dialog.showModal();
    paint();
  }

  window.KinoTonight = { banner, open, suggest };
})();
