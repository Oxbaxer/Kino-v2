// Kino v2 mockup: springs. A real damped spring is sampled into a CSS linear() easing, so every transition
// in the CSS can feel physical while running on the compositor (no animation library).
// API: window.KinoSpring = { curve(stiffness, damping), PRESETS, reduced() }
(function () {
  'use strict';

  /** Position of a unit spring released from 0 towards 1 at time t (mass 1). */
  function position(k, c, t) {
    const w0 = Math.sqrt(k);
    const zeta = c / (2 * w0);
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w0 * t) * (1 + w0 * t);   // critically damped (or more)
  }

  /** The spring as { easing: 'linear(...)', ms }: sampled until it rests within 0.1 %. */
  function curve(k, c) {
    let end = 0.1;
    while (end < 4 && !(Math.abs(1 - position(k, c, end)) < 0.001 && Math.abs(1 - position(k, c, end - 0.05)) < 0.002)) end += 0.05;
    const n = 48;
    const points = Array.from({ length: n + 1 }, (_, i) => +position(k, c, (end * i) / n).toFixed(4));
    points[n] = 1;
    return { easing: `linear(${points.join(', ')})`, ms: Math.round(end * 1000) };
  }

  const PRESETS = {
    snappy: [320, 30],   // buttons, chips, the menu lens
    gentle: [140, 20],   // cards, sheets, pages
    bouncy: [380, 18],   // focus pop on posters
  };

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';

  function apply() {
    const root = document.documentElement.style;
    for (const [name, [k, c]] of Object.entries(PRESETS)) {
      const { easing, ms } = curve(k, c);
      root.setProperty(`--spring-${name}`, easing);
      root.setProperty(`--spring-${name}-d`, `${ms}ms`);
    }
  }

  if (typeof document !== 'undefined' && CSS.supports('transition-timing-function', 'linear(0, 1)')) apply();
  window.KinoSpring = { curve, PRESETS, reduced };
})();
