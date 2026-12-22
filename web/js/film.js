// Kino v2 mockup: the film page. When it ends if you start now, picture and sound in plain words, the file
// version to play, « Vu », and more by the same director.
// The « Favori » heart serves films and series.
// API: window.KinoFilm = { timing(t), facts(t), seenButton(t), favButton(t), isFav(t), mountFav(view, t, signal), byDirector(t), isSeen(id), mount(view, t, signal) }
(function () {
  'use strict';

  const { titles } = window.KinoData;
  const { esc } = window.KinoArt;
  const S = window.KinoStore;
  let seen, versionOf, favs;   // the profile in use's, read again when the profile changes
  const load = () => { seen = new Set(window.KinoLive ? titles.filter(t=>t.played).map(t=>t.id) : S.read('kino2.seen', (p) => (p === S.OWNER ? window.KinoJournal.seedIds() : []))); versionOf = S.read('kino2.version', () => ({})); favs = S.read('kino2.fav', () => []); };
  load();
  addEventListener('kino:profile', load);
  const CLOCK_MS = 30000;

  const ICON = {
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    seen: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/></svg>',
  };

  const hm = (m) => (m >= 60 ? tr('{x} h {x2}',{x:Math.floor(m / 60),x2:String(m % 60).padStart(2, '0')}) : tr('{m} min',{m}));
  const leftOf = (t) => Math.round(t.mins * (1 - window.KinoData.progressOf(t)));
  function endsAt(minutes) {
    const d = new Date(Date.now() + minutes * 60000);
    return tr('Fin à {x} h {x2}',{x:d.getHours(),x2:String(d.getMinutes()).padStart(2, '0')});
  }

  /** « Il reste 47 min · Fin à 23 h 12 », with a thin bar when the film is started. */
  function timing(t) {
    const p = window.KinoData.progressOf(t);
    const started = p > 0;
    const bar = started ? `<span class="timing-bar"><i style="--p:${p}"></i></span>` : '';
    return `<p class="timing">${bar}<span>${started ? tr('Il reste {t}',{t:hm(leftOf(t))}) : hm(t.mins)}</span>
      <span class="timing-dot" aria-hidden="true">·</span><span data-ends>${endsAt(leftOf(t))}</span></p>`;
  }

  /** The tech badges told plainly: what the picture is, what you hear, which subtitles exist. */
  function plain(t) {
    const has = (x) => t.tech.includes(x);
    const picture = [has('4K') ? '4K' : has('1080p') ? 'Full HD' : 'HD', has('Dolby Vision') ? 'Dolby Vision' : has('HDR10') ? 'HDR' : ''].filter(Boolean).join(' · ');
    const sound = [has('Atmos') ? 'Dolby Atmos' : has('DTS-HD') ? 'DTS-HD' : '5.1'];
    const audio = [has('VF') ? tr('Français') : '', has('VOSTFR') ? tr('Version originale') : ''].filter(Boolean).join(', ');
    const subs = has('VOSTFR') ? tr('Français') : tr('Aucun');
    return { picture, sound: sound.join(''), audio, subs };
  }

  function versionsHTML(t) {
    if (!t.versions || t.versions.length < 2) return '';
    const chosen = versionOf[t.id] ?? 0;
    return `<div class="fact fact--wide"><p class="fact-label">${tr('Qualité du fichier')}</p>
        <div class="versions" role="group" aria-label="${tr('Version à lire')}">
          ${t.versions.map((v, i) => `<button class="version" type="button" data-version="${i}" data-focus aria-pressed="${i === chosen}">
            <b>${esc(v.label)}</b><small>${esc(v.detail)}</small></button>`).join('')}
        </div></div>`;
  }

  function facts(t) {
    const p = t.facts || plain(t);
    return `<section class="facts glass" aria-label="${tr('Image et son')}">
        <div class="fact"><p class="fact-label">${tr('Image')}</p><p class="fact-value">${esc(p.picture)}</p></div>
        <div class="fact"><p class="fact-label">${tr('Son')}</p><p class="fact-value">${esc(p.sound)}</p><p class="fact-more">${esc(p.audio)}</p></div>
        <div class="fact"><p class="fact-label">${tr('Sous-titres')}</p><p class="fact-value">${esc(p.subs)}</p></div>
        ${versionsHTML(t)}
      </section>`;
  }

  function seenButton(t) {
    const on = seen.has(t.id);
    return `<button class="btn btn--icon glass" type="button" data-seen="${t.id}" aria-pressed="${on}"
      aria-label="${on ? tr('Marquer comme non vu') : tr('Marquer comme vu')}" title="${on ? tr('Vu') : tr('Marquer comme vu')}">${on ? ICON.seen : ICON.eye}</button>`;
  }

  const isFav = (t) => (t.live ? t.favorite : favs.includes(t.id));
  const favLabel = (on) => (on ? tr('Retirer de mes favoris') : tr('Ajouter à mes favoris'));
  const favButton = (t) => `<button class="btn btn--icon glass" type="button" data-fav aria-pressed="${isFav(t)}" aria-label="${favLabel(isFav(t))}" title="${favLabel(isFav(t))}">${ICON.heart}</button>`;
  function mountFav(view, t, signal) {
    view.querySelector('[data-fav]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget, on = !isFav(t);
      if (t.live) {
        b.setAttribute('aria-busy', 'true');
        try {
          await window.KinoServer.api(`/UserFavoriteItems/${encodeURIComponent(t.id)}?userId=${encodeURIComponent(window.KinoLive.uid)}`, { method: on ? 'POST' : 'DELETE' });
        } catch { window.KinoLive.say(tr('Tes favoris n’ont pas pu être enregistrés. Réessaie dans un instant.')); return; }
        finally { b.removeAttribute('aria-busy'); }
        t.favorite = on;
      } else {
        favs = on ? [...favs, t.id] : favs.filter((id) => id !== t.id);
        S.write('kino2.fav', favs);
      }
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', favLabel(on));
      b.title = favLabel(on);
      b.animate?.([{ transform: 'scale(.8)' }, { transform: 'scale(1)' }], { duration: 420, easing: getComputedStyle(document.documentElement).getPropertyValue('--spring-bouncy') || 'ease-out' });
    }, { signal });
  }

  const byDirector = (t) => titles.filter((o) => o.id !== t.id && t.by && o.by === t.by);

  function mount(view, t, signal) {
    const clock = setInterval(() => {
      const el = view.querySelector('[data-ends]');
      if (el) el.textContent = endsAt(leftOf(t));
    }, CLOCK_MS);
    signal?.addEventListener('abort', () => clearInterval(clock));

    view.querySelector('[data-seen]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      const on = !seen.has(t.id);
      if(t.live){
        b.disabled=true;
        try{
          await window.KinoServer.api('/UserPlayedItems/'+t.id+'?userId='+window.KinoLive.uid,{method:on?'POST':'DELETE'});
          t.played=on;
          t.progress=0;
          S.write('kino2.stop.'+t.id,null);
        }catch{b.insertAdjacentHTML('afterend','<small>'+tr('Modification refusée.')+'</small>');return;}
        finally{b.disabled=false;}
      }
      on ? seen.add(t.id) : seen.delete(t.id);
      S.write('kino2.seen', [...seen]);
      on ? window.KinoJournal.add(t.id) : window.KinoJournal.removeToday(t.id);   // « Vu » writes today in the journal
      view.querySelector('[data-journal-note]')?.replaceWith(document.createRange().createContextualFragment(window.KinoJournal.noteFor(t)));
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? tr('Marquer comme non vu') : tr('Marquer comme vu'));
      b.title = on ? tr('Vu') : tr('Marquer comme vu');
      b.innerHTML = on ? ICON.seen : ICON.eye;
      b.animate?.([{ transform: 'scale(.8)' }, { transform: 'scale(1)' }], { duration: 420, easing: getComputedStyle(document.documentElement).getPropertyValue('--spring-bouncy') || 'ease-out' });
    }, { signal });

    view.querySelector('.versions')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-version]');
      if (!b) return;
      view.querySelectorAll('[data-version]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      versionOf[t.id] = Number(b.dataset.version);
      S.write('kino2.version', versionOf);
    }, { signal });
  }

  const isSeen = (id) => seen.has(id);

  window.KinoFilm = { timing, facts, seenButton, favButton, isFav, mountFav, byDirector, isSeen, mount };
})();
