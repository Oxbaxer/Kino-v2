// Kino admin: the list of Administration › Téléchargements, one line per download like a classic client. A series is one line,
// its seasons under it. No request here: downloads.js asks and acts, this file sorts, adds up and draws.
// API: KinoDownloadsList = { partOf, nameOf, isStalled, entries, whole, tableHTML, detailHTML, SORTS, size, speed, duration, UNITS, toSpeed, fromSpeed }
(function () {
  'use strict';

  const I18n = (typeof window === 'undefined' ? globalThis : window).KinoI18n;
  const { t, n } = I18n;
  const LOCALE = I18n.locale;
  const one = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
  const two = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
  const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const PATHS = {
    pause: '<path d="M8 5v14M16 5v14"/>', resume: '<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>', remove: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', fold: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

  // ---------- Words and figures ----------

  const size = (bytes) => (bytes >= 1e9 ? t('{size} Go', { size: one.format(bytes / 1e9) })
    : bytes >= 1e6 ? t('{size} Mo', { size: one.format(bytes / 1e6) })
      : t('{size} Ko', { size: Math.max(0, Math.round(bytes / 1e3)) }));
  const speed = (bps) => (bps > 0 ? `${size(bps)}/s` : t('0 Ko/s'));
  const orDash = (value, text) => (value > 0 ? text(value) : '—');

  // The speed menu: what is typed, in the unit chosen, and bytes per second (0: no limit).
  const UNITS = { mo: { label: t('Mo/s'), bytes: 1e6, digits: 2 }, ko: { label: t('Ko/s'), bytes: 1e3, digits: 0 } };
  const SPEED_MIN = 50e3, SPEED_MAX = 10e9;
  /** '' → 0; null when it is not a speed Kino accepts. */
  function toSpeed(typed, unit) {
    if (String(typed).trim() === '') return 0;
    const bytes = Math.round(Number(typed) * UNITS[unit].bytes);
    return bytes === 0 || (bytes >= SPEED_MIN && bytes <= SPEED_MAX) ? bytes : null;
  }
  const fromSpeed = (bytes, unit) => (bytes ? String(Number((bytes / UNITS[unit].bytes).toFixed(UNITS[unit].digits))) : '');

  /** « 12 min », « 2 h 05 », « 1 j 4 h ». */
  function duration(seconds) {
    const m = Math.max(1, Math.round(seconds / 60));
    if (m < 60) return t('{m} min', { m });
    const h = Math.floor(m / 60);
    if (h < 24) return t('{h} h {m}', { h, m: String(m % 60).padStart(2, '0') });
    return t('{d} j {h} h', { d: Math.floor(h / 24), h: h % 24 });
  }

  /** What a line brings of its series: « Saison 15 », « Saison 1 · Épisode 2 »; its whole title when it does not say. */
  function partOf(d) {
    const title = String(d.title || '');
    const pack = /(?:saison|season) (\d+)$/i.exec(title);
    const code = /\bS(\d{1,3})(?:E(\d{1,4}))?$/i.exec(title);
    if (code?.[2]) return t('Saison {season} · Épisode {episode}', { season: Number(code[1]), episode: Number(code[2]) });
    if (pack || code) return t('Saison {number}', { number: Number((pack || code)[1]) });
    const last = title.split(' · ').pop();
    return last.charAt(0).toUpperCase() + last.slice(1);
  }
  const nameOf = (d) => (d.group && partOf(d) !== d.title && partOf(d) !== d.group ? `${d.group} · ${partOf(d)}` : d.title);

  const isStalled = (d) => Boolean(d.stalled || (!d.done && (d.state === 'waiting' || d.state === 'error' || d.problem)));

  /** The word and the colour of a line: blue moves, green shared, orange stuck, grey rests. */
  function stateOf(d) {
    if (d.done && d.inQueue) return [t('Rangement'), 'dl'];
    if (d.state === 'error') return [t('Erreur'), 'bad'];
    if (isStalled(d)) return [t('Bloqué'), 'warn'];
    return {
      downloading: [t('En cours'), 'dl'], starting: [t('Démarrage'), 'dl'], queued: [t('En file'), 'off'], paused: [t('En pause'), 'off'],
      checking: [t('Vérification'), 'off'], sharing: [t('Partagé'), 'ok'], shared: [t('Partage arrêté'), 'off'],
    }[d.state] || [t('Inconnu'), 'off'];
  }

  // ---------- Order, and series on one line ----------

  const rank = (d) => (d.done ? (d.inQueue ? 2 : 6) : isStalled(d) ? 0 : { downloading: 1, starting: 1, checking: 2, queued: 3, paused: 5 }[d.state] ?? 4);
  const SORTS = [
    { key: 'name', label: t('Nom') }, { key: 'state', label: t('État') }, { key: 'progress', label: t('Progression') },
    { key: 'size', label: t('Taille'), num: true }, { key: 'speed', label: t('Réception'), num: true }, { key: 'upSpeed', label: t('Envoi'), num: true },
    { key: 'eta', label: t('Reste'), num: true }, { key: 'ratio', label: t('Ratio'), num: true },
  ];
  // The time left of a finished one is that of its sharing: not what the column says.
  const etaOf = (d) => (d.done || !d.eta ? null : d.eta);
  const VALUE = { name: () => 0, state: (d) => d.rank ?? rank(d), eta: (d) => etaOf(d) ?? Infinity };
  function comparer(sort, dir) {
    const value = VALUE[sort] || ((d) => Number(d[sort]) || 0);
    const names = (a, b) => a.label.localeCompare(b.label, LOCALE, { numeric: true });
    return (a, b) => {
      const x = value(a), y = value(b);
      if (x !== y) return (x < y ? -1 : 1) * dir;
      return names(a, b) * (sort === 'name' ? dir : 1);
    };
  }

  const keyOfGroup = (name) => String(name).normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

  /** A series as one line: what its lines add up to. */
  function whole(key, items) {
    const sum = (field) => items.reduce((total, d) => total + (Number(d[field]) || 0), 0);
    const all = sum('size');
    const busy = items.filter((d) => !d.done);
    const times = busy.map(etaOf).filter(Boolean);
    const first = (busy.length ? busy : items).reduce((a, b) => (rank(b) < rank(a) ? b : a));
    return {
      key, items, label: (items.find((d) => d.inQueue) || items[0]).group, state: first.state, stalled: isStalled(first), inQueue: first.inQueue,
      done: !busy.length, busy: busy.length, rank: rank(first), size: all, left: sum('left'), speed: sum('speed'), upSpeed: sum('upSpeed'),
      progress: all ? 100 * (1 - sum('left') / all) : 100, eta: times.length ? Math.max(...times) : null, ratio: all ? sum('uploaded') / all : 0,
    };
  }

  /** The lines in order: films, and series with at least two lines gathered as one. */
  function entries(items, { sort = 'state', dir = 1 } = {}) {
    const groups = new Map();
    for (const d of items) {
      const key = d.group ? `g:${keyOfGroup(d.group)}` : d.id;
      groups.set(key, [...(groups.get(key) || []), d]);
    }
    const order = comparer(sort, dir);
    return [...groups].map(([key, list]) => (list.length > 1
      ? whole(key, list.map((d) => ({ ...d, label: partOf(d) })).sort(order))
      : { ...list[0], label: nameOf(list[0]) })).sort(order);
  }

  // ---------- Drawing ----------

  const control = (act, ref, label, inner, more = '') => `<button type="button" class="dl-ic" data-dl="${act}" data-ref="${esc(ref)}" aria-label="${esc(label)}" title="${esc(label)}"${more}>${inner}</button>`;

  /** The one thing done most often on a line, without opening it. */
  function quickHTML(d, busy) {
    if (busy) return `<span class="dl-wait">${t('Un instant…')}</span>`;
    if (d.done && d.inQueue) return '';
    const [act, words] = d.done ? ['remove', t('Arrêter le partage')] : d.state === 'paused' ? ['resume', t('Reprendre')] : ['pause', t('Mettre en pause')];
    return control(act, d.id, `${words} : ${nameOf(d)}`, icon(act), ' data-col="act"');
  }

  function cellsHTML(d, { name, check, acts }) {
    const [word, tone] = stateOf(d);
    const label = d.items && d.busy && d.busy < d.items.length && !d.stalled ? t('{count} à finir', { count: d.busy }) : word;
    const pill = `<span class="dl-state dl-t-${tone}">${esc(label)}</span>`;
    const left = etaOf(d) ? duration(etaOf(d)) : '';
    const pct = Math.floor(d.progress);
    const ratio = orDash(d.ratio, (r) => two.format(r));
    const short = [pill, d.speed > 0 ? `↓ ${speed(d.speed)}` : size(d.size), left, d.done && d.ratio > 0 ? t('Ratio {ratio}', { ratio }) : ''].filter(Boolean).join(' · ');
    return `<td class="dl-c-check">${check}</td>
      <td class="dl-c-name"><div class="dl-name">${name}</div></td>
      <td class="dl-c-state">${pill}</td>
      <td class="dl-c-prog"><div class="dl-prog"><span class="dl-track dl-b-${d.done ? 'ok' : tone}"><i style="width:${pct}%"></i></span><b>${pct} %</b></div></td>
      <td class="dl-c-size dl-num">${esc(size(d.size))}</td>
      <td class="dl-c-down dl-num${d.speed > 0 ? ' dl-t-dl' : ''}">${orDash(d.speed, speed)}</td>
      <td class="dl-c-up dl-num${d.upSpeed > 0 ? ' dl-t-ok' : ''}">${orDash(d.upSpeed, speed)}</td>
      <td class="dl-c-eta dl-num">${left || '—'}</td>
      <td class="dl-c-ratio dl-num">${ratio}</td>
      <td class="dl-c-short">${short}</td>
      <td class="dl-c-act"><div class="dl-acts">${acts}</div></td>`;
  }

  const tick = (act, ref, label, checked) => `<input type="checkbox" data-dl="${act}" data-ref="${esc(ref)}" data-col="check" aria-label="${esc(t('Choisir {title}', { title: label }))}"${checked ? ' checked' : ''}>`;

  function lineHTML(d, view, child) {
    return `<tr class="dl-row${child ? ' dl-child' : ''}${view.open === d.id ? ' is-open' : ''}" data-row="${esc(d.id)}">${cellsHTML(d, {
      check: tick('check', d.id, nameOf(d), view.chosen.has(d.id)),
      name: `<button type="button" class="dl-open" data-dl="open" data-ref="${esc(d.id)}" data-col="name" aria-expanded="${view.open === d.id}">${esc(d.label)}</button>`,
      acts: quickHTML(d, view.busy.has(d.id)) + control('more', d.id, t('Détails et actions'), icon('more'), ' tabindex="-1"'),
    })}</tr>`;
  }

  function groupHTML(g, view) {
    const open = !view.closed.has(g.key);
    const running = g.items.some((d) => !d.done && d.state !== 'paused');
    const act = running ? 'pause-group' : 'resume-group';
    const words = running ? t('Tout mettre en pause') : t('Tout reprendre');
    const busy = g.items.some((d) => view.busy.has(d.id));
    return `<tr class="dl-row dl-group" data-row="${esc(g.key)}">${cellsHTML(g, {
      check: tick('check-group', g.key, g.label, g.items.every((d) => view.chosen.has(d.id))),
      name: `<button type="button" class="dl-open dl-fold" data-dl="fold" data-ref="${esc(g.key)}" data-col="name" aria-expanded="${open}">${icon('fold')}<span>${esc(g.label)}</span></button><small>${esc(n(g.items.length, '{n} élément', '{n} éléments'))}</small>`,
      acts: g.busy && !busy ? `${control(act, g.key, `${words} : ${g.label}`, icon(running ? 'pause' : 'resume'), ' data-col="act"')}<span class="dl-ic dl-gap"></span>` : '',
    })}</tr>${open ? g.items.map((d) => lineHTML(d, view, true)).join('') : ''}`;
  }

  /** @param {{ sort, dir, open, chosen: Set, closed: Set, busy: Set }} view what is chosen, open and folded */
  function tableHTML(items, view) {
    const head = SORTS.map(({ key, label, num }) => {
      const on = view.sort === key;
      const col = { progress: 'prog', speed: 'down', upSpeed: 'up' }[key] || key;
      return `<th scope="col" class="dl-c-${col}${num ? ' dl-num' : ''}"${on ? ` aria-sort="${view.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" class="dl-sortby" data-dl="sort" data-ref="${key}">${esc(label)}${on ? `<span aria-hidden="true">${view.dir > 0 ? '↑' : '↓'}</span>` : ''}</button></th>`;
    }).join('');
    const every = items.every((d) => view.chosen.has(d.id));
    const rows = entries(items, view).map((e) => (e.items ? groupHTML(e, view) : lineHTML(e, view, false))).join('');
    return `<table class="dl-table"><thead><tr><th class="dl-c-check"><input type="checkbox" data-dl="check-all" data-ref="" aria-label="${esc(t('Tout choisir'))}"${every ? ' checked' : ''}></th>${head}<th class="dl-c-act"><span class="adm-sr">${t('Actions')}</span></th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  /** Everything about one line, its actions in words. `endless`: sharing has no end. */
  function detailHTML(d, { busy = false, endless = false } = {}) {
    const seen = d.connected || { seeds: 0, peers: 0 };
    const facts = d.done
      ? [[t('Taille'), size(d.size)], [t('Envoyé'), size(d.uploaded || 0)], [t('Ratio'), two.format(d.ratio || 0)], [t('Envoi'), orDash(d.upSpeed, speed)],
        [t('Partagé depuis'), duration(d.sharedFor || 0)], ...(d.eta && !endless ? [[t('Fin du partage dans'), duration(d.eta)]] : [])]
      : [[t('Reçu'), t('{done} sur {size}', { done: size(d.size - d.left), size: size(d.size) })], [t('Réception'), orDash(d.speed, speed)],
        [t('Reste'), etaOf(d) ? duration(etaOf(d)) : '—'], [t('Partageurs'), seen.seeds]];
    const button = (act, label, cls = '') => `<button type="button" class="btn ${cls || 'glass'}" data-dl="${act}" data-ref="${esc(d.id)}">${esc(label)}</button>`;
    let acts;
    if (busy) acts = `<span class="dl-wait">${t('Un instant…')}</span>`;
    else if (d.done) acts = d.inQueue ? '' : button('remove', t('Arrêter le partage'));
    else {
      acts = (isStalled(d) ? button('change-source', t('Changer de source'), 'glass glass--prime') + button('reannounce', t('Relancer')) : button('top', t('Télécharger en premier')))
        + (d.state === 'paused' ? button('resume', t('Reprendre')) : button('pause', t('Pause'))) + button('remove', t('Retirer'), 'glass dl-bad');
    }
    const said = d.problem || (isStalled(d) ? t('Personne ne partage ce fichier en ce moment : relance-le, ou choisis une autre source.')
      : d.done && d.inQueue ? t('Rangement dans la bibliothèque…') : '');
    return `<section class="dl-detail" aria-label="${esc(t('Détails et actions'))}">
      <div class="dl-detail-who"><h3>${esc(nameOf(d))}</h3><p>${esc(d.release)}</p></div>
      <div class="dl-detail-acts">${acts}${control('close', d.id, t('Fermer'), icon('close'))}</div>
      ${said ? `<p class="dl-said">${esc(said)}</p>` : ''}
      <dl>${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </section>`;
  }

  const api = { partOf, nameOf, isStalled, stateOf, entries, tableHTML, detailHTML, SORTS, icon, size, speed, duration, UNITS, toSpeed, fromSpeed };
  if (typeof window !== 'undefined') window.KinoDownloadsList = api;
  else globalThis.KinoDownloadsList = api;
})();
