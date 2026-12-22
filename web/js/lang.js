// The language of Kino v2's own screens. The French written in the code is the key: tr('Reprendre'),
// tr('Il reste {t}', { t }), trn(count, one, many, vars). English comes from lang-en.js, read only when needed.
// Kept apart from the shared scripts' dictionaries (KinoI18n.t), where a word can need another English.
// Loaded right after i18n.js and before every other script. API: tr, trn, KinoLang = { lang, locale, add, card, mount }
(function () {
  'use strict';
  const I = window.KinoI18n;
  const english = {};
  const own = I.translator(I.lang, english);
  window.tr = own.t;
  window.trn = own.n;

  const SHOWN = ['aria-label', 'title', 'placeholder'];
  /** The words written in index.html itself. data-tr-context tells apart a word with two meanings. */
  function translatePage(root) {
    const word = (text, el) => {
      const key = text.trim();
      const context = el.dataset.trContext;
      return key ? text.replace(key, () => own.t(context ? `${key}|${context}` : key)) : text;
    };
    for (const el of root.querySelectorAll('*')) {
      if (el.matches('script, style')) continue;
      for (const name of SHOWN) if (el.hasAttribute(name)) el.setAttribute(name, word(el.getAttribute(name), el));
      for (const node of el.childNodes) if (node.nodeType === Node.TEXT_NODE) node.data = word(node.data, el);
    }
  }
  function add(entries) {
    Object.assign(english, entries);
    translatePage(document.body);
  }

  const card = () => `<section class="admin-card glass prefs-card" aria-labelledby="pr-lang">
      <h2 id="pr-lang">Langue · Language</h2>
      <div class="filters" role="group" aria-label="Langue · Language">${[['auto', tr('Comme l’appareil')], ['fr', 'Français'], ['en', 'English']].map(([value, label]) =>
        `<button type="button" class="filter" data-lang="${value}" data-focus aria-pressed="${I.choice() === value}">${label}</button>`).join('')}</div>
      <p class="admin-sub setting-note">${tr('La page se recharge dans la langue choisie. Les résumés des films gardent la langue du serveur.')}</p>
    </section>`;
  function mount(view, signal) {
    view.addEventListener('click', (e) => {
      const button = e.target.closest('[data-lang]');
      if (!button || button.dataset.lang === I.choice()) return;
      I.choose(button.dataset.lang);
      location.reload();
    }, { signal });
  }

  window.KinoLang = { lang: I.lang, locale: I.locale, add, card, mount };
  if (I.lang === 'en') document.write('<script src="js/lang-en.js"></' + 'script>');
})();
