// Kino v2 mockup: generated artwork. Each title gets an art-house poster and a wide backdrop drawn as SVG
// from its palette and motif, so the mockup needs no third-party image.
// API: window.KinoArt = { poster(title), backdrop(title), esc(text) }
(function () {
  'use strict';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /** Shapes of one motif in a w×h frame, drawn in the accent colour `a` over the base `b`. */
  function motif(kind, w, h, a, b) {
    const cx = w / 2, cy = h * 0.42, r = Math.min(w, h);
    switch (kind) {
      case 'sun': return `<circle cx="${cx}" cy="${cy}" r="${r * 0.28}" fill="${a}"/>` +
        Array.from({ length: 7 }, (_, i) => `<rect x="0" y="${cy + r * 0.04 + i * r * 0.05}" width="${w}" height="${r * 0.018 + i * 2}" fill="${b}"/>`).join('');
      case 'arch': return `<path d="M${w * 0.22} ${h} V${h * 0.42} a${w * 0.28} ${w * 0.28} 0 0 1 ${w * 0.56} 0 V${h}Z" fill="${a}" opacity=".85"/>` +
        `<path d="M${w * 0.32} ${h} V${h * 0.5} a${w * 0.18} ${w * 0.18} 0 0 1 ${w * 0.36} 0 V${h}Z" fill="${b}" opacity=".9"/>`;
      case 'bath': return `<rect x="${w * 0.18}" y="${h * 0.3}" width="${w * 0.64}" height="${h * 0.34}" rx="6" fill="${a}"/>` +
        `<path d="M${w * 0.1} ${h * 0.32} L${cx} ${h * 0.14} L${w * 0.9} ${h * 0.32}Z" fill="${b}"/>` +
        Array.from({ length: 5 }, (_, i) => `<circle cx="${w * (0.26 + i * 0.12)}" cy="${h * 0.48}" r="${r * 0.025}" fill="${b}" opacity=".8"/>`).join('');
      case 'grid': return Array.from({ length: 9 }, (_, i) => `<line x1="${(i / 8) * w}" y1="${h * 0.55}" x2="${cx + (i / 8 - 0.5) * w * 4}" y2="${h}" stroke="${a}" stroke-width="2" opacity=".7"/>`).join('') +
        Array.from({ length: 6 }, (_, i) => `<line x1="0" x2="${w}" y1="${h * 0.55 + i * i * h * 0.014}" y2="${h * 0.55 + i * i * h * 0.014}" stroke="${a}" stroke-width="2" opacity=".6"/>`).join('') +
        `<circle cx="${cx}" cy="${h * 0.4}" r="${r * 0.16}" fill="none" stroke="${a}" stroke-width="3"/>`;
      case 'horizon': return `<rect y="${h * 0.58}" width="${w}" height="${h * 0.42}" fill="${a}" opacity=".9"/>` +
        `<circle cx="${w * 0.7}" cy="${h * 0.58}" r="${r * 0.12}" fill="${b}"/>` +
        `<rect x="${w * 0.2}" y="${h * 0.42}" width="${w * 0.012}" height="${h * 0.16}" fill="${b}"/>`;
      case 'rings': return Array.from({ length: 6 }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${r * (0.08 + i * 0.07)}" fill="none" stroke="${a}" stroke-width="${2 + i}" opacity="${0.9 - i * 0.12}"/>`).join('');
      case 'dune': return `<path d="M0 ${h * 0.62} Q${w * 0.3} ${h * 0.48} ${w * 0.55} ${h * 0.6} T${w} ${h * 0.55} V${h} H0Z" fill="${a}"/>` +
        `<path d="M0 ${h * 0.78} Q${w * 0.4} ${h * 0.66} ${w} ${h * 0.8} V${h} H0Z" fill="${b}" opacity=".7"/>` +
        `<circle cx="${w * 0.72}" cy="${h * 0.26}" r="${r * 0.06}" fill="${a}"/>`;
      case 'orbit': return `<ellipse cx="${cx}" cy="${cy}" rx="${r * 0.4}" ry="${r * 0.12}" fill="none" stroke="${a}" stroke-width="3" transform="rotate(-18 ${cx} ${cy})"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${r * 0.15}" fill="${a}"/><circle cx="${cx + r * 0.33}" cy="${cy - r * 0.12}" r="${r * 0.03}" fill="${a}"/>`;
      case 'stripes': return Array.from({ length: 12 }, (_, i) => `<rect x="${i * w / 12}" y="0" width="${w / 24}" height="${h}" fill="${a}" opacity="${0.15 + (i % 3) * 0.2}"/>`).join('') +
        `<rect x="${w * 0.15}" y="${h * 0.3}" width="${w * 0.7}" height="${h * 0.012}" fill="${a}"/>`;
      case 'dots': return Array.from({ length: 30 }, (_, i) => `<circle cx="${((i * 37) % 100) / 100 * w}" cy="${((i * 53) % 70) / 100 * h + h * 0.05}" r="${r * (0.012 + (i % 4) * 0.008)}" fill="${a}" opacity=".85"/>`).join('');
      case 'stairs': return Array.from({ length: 7 }, (_, i) => `<rect x="${w * 0.1 + i * w * 0.11}" y="${h * 0.7 - i * h * 0.07}" width="${w * 0.11}" height="${h * 0.3 + i * h * 0.07}" fill="${a}" opacity="${0.4 + i * 0.08}"/>`).join('');
      default: return '';
    }
  }

  /** Splits a title into poster lines of at most `max` characters. */
  function lines(title, max) {
    return title.split(' ').reduce((acc, word) => {
      const last = acc[acc.length - 1];
      if (last && (last + ' ' + word).length <= max) acc[acc.length - 1] = last + ' ' + word;
      else acc.push(word);
      return acc;
    }, []);
  }

  const uri = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const cache = new Map();
  const memo = (key, make) => (cache.has(key) ? cache.get(key) : (cache.set(key, make()), cache.get(key)));

  function poster(t) {
    if(t.poster) return t.poster;
    return memo(`p:${t.id}`, () => {
      const [main, accent, deep] = t.palette;
      const w = 400, h = 600;
      const text = lines(t.title.toUpperCase(), 13);
      const size = text.length > 2 ? 34 : 44;
      const words = text.map((l, i) => `<text x="28" y="${h - 40 - (text.length - 1 - i) * size * 1.02}" font-size="${size}">${esc(l)}</text>`).join('');
      return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${deep}"/><stop offset="1" stop-color="${main}"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>${motif(t.motif, w, h, accent, deep)}<rect width="${w}" height="${h}" fill="url(#s)"/>
<g font-family="Segoe UI Variable Display, SF Pro Display, Inter, system-ui, sans-serif" font-weight="700" fill="#fff" letter-spacing="1">${words}</g>
<text x="28" y="46" font-family="system-ui, sans-serif" font-size="15" fill="#fff" opacity=".75" letter-spacing="3">${t.year} · ${esc(t.by.toUpperCase())}</text></svg>`);
    });
  }

  function backdrop(t) {
    if(t.backdrop) return t.backdrop;
    return memo(`b:${t.id}`, () => {
      const [main, accent, deep] = t.palette;
      const w = 1600, h = 900;
      return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">
<defs><radialGradient id="g" cx=".7" cy=".35" r=".9"><stop offset="0" stop-color="${main}"/><stop offset="1" stop-color="${deep}"/></radialGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/><g transform="translate(${w * 0.32} 0)">${motif(t.motif, w * 0.7, h, accent, deep)}</g></svg>`);
    });
  }

  /** A 16:9 still for one episode: the series' motif, framed differently for each episode and season. */
  function still(t, season, ep) {
    const real=t.episodeList?.find(e=>e.season===season&&e.ep===ep);
    if(real?.image)return real.image;
    return memo(`s:${t.id}:${season}:${ep}`, () => {
      const p = t.palette, r = (season - 1) % 3;   // each season gets its own light
      const [main, accent, deep] = [p[r], p[(r + 1) % 3], p[(r + 2) % 3]];
      const w = 640, h = 360;
      const dx = -((ep * 97) % 300), zoom = 0.8 + ((ep * 7) % 5) * 0.22, cy = ((ep * 53) % 160) - 90;
      const flip = ep % 2 ? `translate(${w} 0) scale(-1 1)` : '';
      return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${deep}"/><stop offset="1" stop-color="${main}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/><g transform="${flip}"><g transform="translate(${dx} ${cy}) scale(${zoom})">${motif(t.motif, w * 1.2, h * 1.3, accent, deep)}</g></g></svg>`);
    });
  }

  window.KinoArt = { poster, backdrop, still, esc };
})();
