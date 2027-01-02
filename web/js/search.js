// Kino v2 mockup: search. A glass palette (Ctrl K or /) that filters as you type, accents ignored.
// API: window.KinoSearch = { open() }
(function () {
  'use strict';

  const { titles } = window.KinoData;
  const { poster, esc } = window.KinoArt;
  const dialog = document.getElementById('search');
  const input = dialog.querySelector('input');
  dialog.querySelector('.search-close').addEventListener('click', () => dialog.close());
  const list = dialog.querySelector('.search-results');

  const results = q => window.KinoExplore.search(titles.filter(window.KinoRights.allowed), q);

  function paint() {
    const found = results(input.value);
    list.scrollTop = 0;
    list.innerHTML = found.length
      ? found.map((t) => `<li><a href="#/titre/${t.id}" data-focus>
          <img src="${poster(t)}" alt="" width="40" height="60"><span><b>${esc(t.title)}</b><small>${t.year} · ${esc(t.by)}</small></span></a></li>`).join('')
      : `<li class="search-empty">${tr('Rien pour « {value} ».',{value:esc(input.value)})}</li>`;
    // A real server: the same words in the catalogue of what can be asked for.
    const q = input.value.trim();
    list.dataset.q = q;
    if (q && window.KinoLive?.access.ask) list.insertAdjacentHTML('beforeend', `<li class="search-more"><a href="#/souhaits/recherche/${encodeURIComponent(q)}" data-focus>${tr('Chercher « {q} » hors de ta bibliothèque',{q:esc(q)})}</a></li>`);
    window.KinoOthers.search(q, list);
  }

  function open() {
    if (window.KinoLive?.offline || dialog.open || document.documentElement.classList.contains('account-only')) return;
    input.value = '';
    paint();
    dialog.showModal();
    input.focus();
  }

  input.addEventListener('input', paint);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { list.querySelector('a')?.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('a')?.focus(); }
  });
  list.addEventListener('click', (e) => { if (e.target.closest('a')) dialog.close(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !e.target.matches('input, textarea'))) { e.preventDefault(); open(); }
  });

  window.KinoSearch = { open };
})();
