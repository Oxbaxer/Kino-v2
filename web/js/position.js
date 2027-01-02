// Mark the exact link in the current history entry. No persistent profile data.
(function () {
  'use strict';
  function remember(route, links, index, y, top) {
    const href = links[index];
    return { route, href, occurrence: links.slice(0,index).filter(x => x === href).length, y, top };
  }
  function recall(mark, route, links, top) {
    if (!mark || mark.route !== route) return null;
    let n = mark.occurrence;
    const index = links.findIndex(x => x === mark.href && n-- === 0);
    return index < 0 ? null : { index, y: Math.max(0, mark.y + top - mark.top) };
  }
  function canReturn(route, origin, overlay) {
    return !overlay && /^#\/(?:titre\/|ailleurs\/|explorer(?:\/|$))/.test(route) && route === origin;
  }
  if (typeof window === 'undefined') { module.exports = {remember, recall, canReturn}; return; }

  const root = document.getElementById('view');
  const selector = 'a[href^="#/titre/"], a[href^="#/ailleurs/"], a[href^="#/explorer"]';
  const links = () => [...root.querySelectorAll(selector)];
  const route = () => location.hash || '#/';
  const profile = () => window.KinoProfiles.current().id;
  history.scrollRestoration = 'manual';
  // Only use history.back for pages reached from inside this copy of Kino.
  let destination;
  addEventListener('hashchange', () => {
    if (destination === route()) history.replaceState({...history.state, kinoDetail: destination}, '');
    destination = null;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
    const overlay = document.querySelector('dialog[open], [role="dialog"]:not([hidden]), #saver:not([hidden])');
    if (canReturn(route(), history.state?.kinoDetail, overlay)) {
      event.preventDefault();
      history.back();
    }
  }, true);
  root.addEventListener('click', event => {
    const link = event.target.closest(selector);
    if (!link || link.hash === route() || event.ctrlKey || event.metaKey || event.shiftKey) return;
    destination = link.hash;
    const all = links();
    const mark = remember(route(), all.map(a => a.hash), all.indexOf(link), scrollY, link.getBoundingClientRect().top + scrollY);
    mark.profile = profile();
    mark.left = link.closest('.track')?.scrollLeft;
    history.replaceState({...history.state, kinoReturn: mark}, '');
  }, true);

  window.KinoPosition = {
    restore() {
      const mark = history.state?.kinoReturn;
      if (!mark || mark.profile !== profile()) return false;
      const all = links();
      const hashes = all.map(a => a.hash);
      const match = recall(mark, route(), hashes, mark.top);
      if (!match) return false;
      const link = all[match.index];
      const track = link.closest('.track');
      if (track && mark.left != null) track.scrollLeft = mark.left;
      const box = link.getBoundingClientRect();
      const target = recall(mark, route(), hashes, box.top + scrollY);
      scrollTo({top: target.y, behavior: 'instant'});
      link.focus({preventScroll: true, focusVisible: document.documentElement.dataset.screen === 'tv'});
      const rect = link.getBoundingClientRect();
      if (rect.top < 72 || rect.bottom > innerHeight - (innerWidth <= 720 ? 76 : 0) || rect.right > innerWidth || rect.left < 0)
        link.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});
      return true;
    }
  };
})();
