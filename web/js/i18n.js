// Kino: the interface's language. The French text written in the code is the key: t('Reprendre') gives the English
// of that sentence when the interface is in English (dictionaries i18n/en-*.js, added with KinoI18n.add), and the
// French itself when it is in French or when a sentence is not translated yet. Values go between braces:
// t('Il reste {size}.', { size }). n(count, one, many) picks the singular or the plural by each language's rule.
// The language follows the device unless one is chosen in Réglages (kept in localStorage kino.lang); changing it
// reloads the page. Loaded before every other script; the pure part (pick, translator) is tested without a page.
(function (root) {
  'use strict';

  const KEY = 'kino.lang';
  const CHOICES = ['auto', 'fr', 'en'];
  const LOCALES = { fr: 'fr-FR', en: 'en-GB' };
  const dictionaries = { en: {} };
  const spoken = { en: [] };   // the services' sentences that hold a value, as patterns

  /** The language to show: the one chosen, else French when the device's first language is French, else English. */
  function pick(choice, languages) {
    if (choice === 'fr' || choice === 'en') return choice;
    const first = String((languages || [])[0] || 'fr').toLowerCase();
    return first.startsWith('fr') ? 'fr' : 'en';
  }

  const fill = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (all, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : all)) : text);

  /** t, n and the locale for one language and one dictionary (French → that language). */
  function translator(lang, dictionary) {
    // A key may end with a context (« Lecture|réglages »): French shows the word alone, English can differ per context.
    const bare = (fr) => fr.replace(/\|[^|{}\s]+$/u, '');
    const word = (fr) => (lang !== 'fr' && Object.hasOwn(dictionary, fr) ? dictionary[fr] : bare(fr));
    const t = (fr, vars) => fill(word(fr), vars);
    const n = (count, one, many, vars) => {
      const singular = lang === 'fr' ? Math.abs(count) < 2 : Math.abs(count) === 1;
      return fill(word(singular ? one : many), { n: count, ...vars });
    };
    return { lang, t, n, locale: LOCALES[lang] || LOCALES.fr };
  }

  function choice() {
    try {
      const saved = root.localStorage?.getItem(KEY);
      return CHOICES.includes(saved) ? saved : 'auto';
    } catch { return 'auto'; }
  }

  /** Keeps the choice on this device; the caller reloads the page. */
  function choose(value) {
    const next = CHOICES.includes(value) ? value : 'auto';
    try { root.localStorage?.setItem(KEY, next); } catch { /* private mode: only this visit */ }
  }

  // Outside a page (the tests, run by Node, which has a navigator too), French: the text written in the code.
  const deviceLanguages = () => (typeof document !== 'undefined' && typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : []);
  const lang = pick(choice(), deviceLanguages());
  const current = translator(lang, dictionaries[lang] || {});

  const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function pattern(fr, text) {
    const names = [];
    const parts = fr.split(/\{(\w+)\}/).map((part, i) => (i % 2 ? (names.push(part), '(.+?)') : escaped(part)));
    return { size: fr.length, names, text, re: new RegExp(`^${parts.join('')}$`, 'su') };
  }

  /** Adds English sentences (French → English). services: what Kino's services answer, recognised by heard. */
  function add(entries, to = 'en', services = false) {
    Object.assign(dictionaries[to] ||= {}, entries);
    if (!services) return;
    const more = Object.entries(entries).filter(([fr]) => /\{\w+\}/.test(fr)).map(([fr, text]) => pattern(fr, text));
    spoken[to] = [...(spoken[to] || []), ...more].sort((a, b) => b.size - a.size);   // the most precise first
  }

  /** A sentence received from one of Kino's services, in the interface's language; an unknown one is left as it is. */
  function heard(text, to = lang) {
    if (to === 'fr' || typeof text !== 'string' || !text) return text;
    const known = dictionaries[to] || {};
    if (Object.hasOwn(known, text)) return known[text];
    if (text.includes(' · ')) return text.split(' · ').map((part) => heard(part, to)).join(' · ');
    for (const p of spoken[to] || []) {
      const found = p.re.exec(text);
      if (!found) continue;
      const value = (v) => (/^\d+,\d+$/.test(v) ? v.replace(',', '.') : v);
      return fill(p.text, Object.fromEntries(p.names.map((name, i) => [name, value(found[i + 1])])));
    }
    return text;
  }

  // The fields where services write sentences: never a title, a name or what someone typed.
  const SENTENCES = ['message', 'what', 'warning', 'lastError', 'notice', 'indexerWarning', 'why', 'rangeLabel', 'label', 'rejections'];

  /** A service's answer with its sentences in the interface's language (a new object). */
  function heardIn(data, to = lang) {
    if (to === 'fr' || !data || typeof data !== 'object') return data;
    if (Array.isArray(data)) return data.map((x) => heardIn(x, to));
    return Object.fromEntries(Object.entries(data).map(([key, value]) => {
      if (!SENTENCES.includes(key)) return [key, heardIn(value, to)];
      return [key, Array.isArray(value) ? value.map((x) => (typeof x === 'string' ? heard(x, to) : heardIn(x, to))) : typeof value === 'string' ? heard(value, to) : heardIn(value, to)];
    }));
  }

  if (typeof document !== 'undefined') document.documentElement.lang = lang;

  root.KinoI18n = {
    lang, locale: current.locale, t: current.t, n: current.n,
    pick, translator, choice, choose, add, heard, heardIn, dictionary: (to) => dictionaries[to] || {},
  };
})(typeof window !== 'undefined' ? window : globalThis);
