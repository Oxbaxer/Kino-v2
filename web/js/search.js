// Kino v2 mockup: search. A glass palette (Ctrl K or /) that filters as you type, accents ignored.
// API: window.KinoSearch = { open() }
(function () {
  'use strict';

  const { titles } = window.KinoData;
  const { poster, esc } = window.KinoArt;
  const dialog = document.getElementById('search');
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('.search-results');

  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function results(q) {
    const f = fold(q.trim());
    if (!f) return titles.slice(0, 6);
    return titles.filter((t) => fold(`${t.title} ${t.by} ${t.genres.join(' ')} ${t.year}`).includes(f)).slice(0, 8);
  }

  function paint() {
    const found = results(input.value);
    list.innerHTML = found.length
      ? found.map((t) => `<li><a href="#/titre/${t.id}" data-focus>
          <img src="${poster(t)}" alt="" width="40" height="60"><span><b>${esc(t.title)}</b><small>${t.year} · ${esc(t.by)}</small></span></a></li>`).join('')
      : `<li class="search-empty">Rien pour « ${esc(input.value)} ».</li>`;
  }

  function open() {
    if (dialog.open) return;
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
