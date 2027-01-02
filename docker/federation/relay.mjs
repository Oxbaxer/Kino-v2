// Trial of the federation (docs/FEDERATION.md, lot 0), not part of an installation. Two small servers between two Kinos:
//   viewer → relay (at home) → door (at the friend's) → the friend's Jellyfin
// The relay checks the viewer and keeps the friend's key out of the page. The door lets a friend's Kino reach the shared titles only:
// Jellyfin gives a video to whoever knows its number, shared or not, and even once the account is disabled. Nothing is written down.
import { createServer, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { pipeline } from 'node:stream';

const ID = '[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const ALLOWED = [
  ['GET', `/Items/(${ID})/Images/(?:Primary|Backdrop)(?:/\\d+)?`],
  ['POST', `/Items/(${ID})/PlaybackInfo`],
  ['GET', `/Videos/(${ID})/(?:stream(?:\\.\\w+)?|master\\.m3u8|main\\.m3u8|hls1/[\\w-]+/-?\\d+\\.\\w+)`],
  ['GET', `/Videos/(${ID})/(${ID})/Subtitles/\\d+/(?:\\d+/)?Stream\\.\\w+`],
  ['DELETE', '/Videos/ActiveEncodings'],
  ['POST', '/Sessions/Playing(?:/Progress|/Stopped|/Ping)?'],
].map(([method, path]) => [method, new RegExp(`^${path}$`, 'i')]);
const plain = (id) => id.replace(/-/g, '').toLowerCase();

/** The titles an allowed request is about, [] when about none; null when it is not one of those playing needs. */
export function titlesOf(method, path, search = new URLSearchParams()) {
  for (const [m, re] of ALLOWED) {
    const hit = m === (method === 'HEAD' ? 'GET' : method) && re.exec(path);
    if (!hit) continue;
    const asked = [...search].filter(([k, v]) => /^(mediaSourceId|itemId)$/i.test(k) && v).map(([, v]) => v);
    return [...new Set([...hit.slice(1).filter(Boolean), ...asked].map(plain))];
  }
  return null;
}

/** Takes the server's key out of a text full of addresses (playlists, playback answers). */
export function withoutKey(text, key) {
  const clean = text.replace(/(\?|&|\\u0026)api_?key=[^&"'\s\\]*(&|\\u0026)?/gi, (_, before, after) => (after ? before : ''));
  return key ? clean.replaceAll(key, '') : clean;
}

const ASKED = ['range', 'if-range', 'accept', 'content-type', 'content-length'];
const GIVEN = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified', 'cache-control'];
const pick = (from, names) => Object.fromEntries(names.filter((n) => from[n] !== undefined).map((n) => [n, from[n]]));
const TEXT = /mpegurl|json/i;
const TEXT_MAX = 4_000_000;

const refuse = (res, status, why) => { if (!res.headersSent) res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: why })); };

/** Passes one request on and its answer back, as it comes: the video is never held. */
function forward(req, res, { url, authorization, key }) {
  const up = (url.startsWith('https:') ? httpsRequest : httpRequest)(url, { method: req.method, headers: { ...pick(req.headers, ASKED), authorization } });
  up.setTimeout(20_000, () => up.destroy(new Error('silent')));
  up.on('error', () => (res.headersSent ? res.destroy() : refuse(res, 502, 'unreachable')));
  res.on('close', () => up.destroy());   // the viewer left: the other side stops sending at once
  req.pipe(up);
  up.on('response', (from) => {
    const headers = pick(from.headers, GIVEN);
    if (!TEXT.test(headers['content-type'] || '')) { res.writeHead(from.statusCode, headers); pipeline(from, res, () => {}); return; }
    const parts = []; let size = 0;
    from.on('data', (c) => { size += c.length; if (size > TEXT_MAX) up.destroy(new Error('too long')); else parts.push(c); });
    from.on('end', () => {
      const body = Buffer.from(withoutKey(Buffer.concat(parts).toString('utf8'), key));
      res.writeHead(from.statusCode, { ...headers, 'content-length': body.length });
      res.end(body);
    });
  });
}

/** Remembers an answer for a while, so that a film does not ask the same thing at every piece. */
export function remember(ask, { ms, max = 5000, now = Date.now }) {
  const known = new Map();
  return async (key) => {
    const seen = known.get(key);
    if (seen && seen.until > now()) return seen.value;
    if (known.size >= max) known.clear();
    const entry = { value: ask(key), until: now() + ms };
    known.set(key, entry);
    return entry.value;
  };
}

/** At the viewer's: /federation/<friend>/… @param friends name → { url, key } ; viewer(token) → is it someone of this Kino? */
export function createRelay({ friends, viewer }) {
  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const [, name, path] = /^\/federation\/(\w+)(\/.*)$/.exec(url.pathname) || [];
    const friend = Object.hasOwn(friends, name || '') ? friends[name] : null;
    if (!friend || !titlesOf(req.method, path)) return refuse(res, 404, 'unknown');
    const token = url.searchParams.get('ApiKey') || /Token="([^"]+)"/.exec(req.headers.authorization || '')?.[1];
    if (!(await viewer(token))) return refuse(res, 401, 'not signed in here');
    url.searchParams.delete('ApiKey');
    return forward(req, res, { url: friend.url + path + url.search, authorization: `Kino ${friend.key}`, key: friend.key });
  });
}

/**
 * At the friend's: the only way in for another Kino. @param kinos key → { name, token } (token: its account on this Jellyfin);
 * shared(name, id) → is this title in a library shared with that Kino? cut(name) closes what it is watching and refuses the rest.
 */
export function createDoor({ jellyfin, kinos, shared }) {
  const open = new Map(), out = new Set();
  const server = createServer(async (req, res) => {
    const kino = kinos.get(/^Kino (\w{32,128})$/.exec(req.headers.authorization || '')?.[1]);
    if (!kino || out.has(kino.name)) return refuse(res, 401, 'not a friend');
    const url = new URL(req.url, 'http://x');
    const titles = titlesOf(req.method, url.pathname, url.searchParams);
    if (!titles) return refuse(res, 404, 'unknown');
    if (!(await Promise.all(titles.map((id) => shared(kino, id)))).every(Boolean)) return refuse(res, 404, 'unknown');   // never says whether it exists
    const theirs = open.get(kino.name) || new Set();
    open.set(kino.name, theirs.add(res));
    res.on('close', () => theirs.delete(res));
    return forward(req, res, { url: jellyfin + url.pathname + url.search, key: kino.token, authorization: `MediaBrowser Client="Kino", Device="Federation", DeviceId="${kino.name}", Version="0", Token="${kino.token}"` });
  });
  return { server, cut: (name) => { out.add(name); for (const res of open.get(name) || []) res.destroy(); }, welcome: (name) => out.delete(name) };
}
