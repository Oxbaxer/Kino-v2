// Grid rows use layout coordinates, unaffected by poster zoom and focus animations.
(function () {
  'use strict';
  function gridStep(tops, index, direction) {
    const row = tops[index];
    const start = tops.indexOf(row);
    const end = tops.lastIndexOf(row);
    const column = index - start;
    if (direction === 'left') return Math.max(start, index - 1);
    if (direction === 'right') return Math.min(end, index + 1);
    if (direction === 'up') {
      if (!start) return null; // Return to the filters.
      return Math.min(start - 1, tops.indexOf(tops[start - 1]) + column);
    }
    if (end + 1 === tops.length) return index;
    return Math.min(end + 1 + column, tops.lastIndexOf(tops[end + 1]));
  }
  if (typeof window === 'undefined') module.exports = {gridStep};
  else window.KinoGridStep = gridStep;
})();
