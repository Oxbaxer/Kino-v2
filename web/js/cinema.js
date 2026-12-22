(function () {
  'use strict';
  function remaining(seconds) {
    if (seconds <= 0) return '';
    if (seconds < 60) return tr('moins d’une minute');
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return tr('{minutes} min',{minutes});
    const rest = minutes % 60;
    return Math.floor(minutes / 60) + ' h' + (rest ? ' ' + String(rest).padStart(2, '0') : '');
  }

  function pauseInfo(chapter, seconds, trailer) {
    if (!chapter || trailer || seconds <= 0) return '';
    return `${tr('Chapitre {n}',{n:chapter.n})} · ${tr('{name}  —  Encore {seconds}',{name:chapter.name,seconds:remaining(seconds)})}`;
  }

  const shouldRotate = (paused, reduced, visible) => !paused && !reduced && visible;
  const cinema = { remaining, pauseInfo, shouldRotate };
  if (typeof window === 'undefined') module.exports = cinema;
  else window.KinoCinema = cinema;
})();
