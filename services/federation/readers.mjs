// What the people of this Kino see of the others' titles. Everything is read in our own catalogue: no page waits for another Kino, except the
// pictures not seen yet. The limits of each account apply here, on the server: an age that is unknown counts as unsuitable.
import { createHmac, timingSafeEqual } from "node:crypto";
import { createRateLimit } from "../keys/auth.mjs";
import { HttpError } from "../keys/lib.mjs";

const TOKEN = /^[A-Za-z0-9]{16,128}$/;
const KNOWN_MS = 30_000;
const PAGE = 60;
const RECENT = 14;
const LATE_MS = 30 * 60_000;       // not heard of for so long: « ne répond pas »
const LOST_MS = 3 * 86_400_000;    // and then off the home page

/** What an account may see: { age, unrated }, or null for nothing at all. */
export function limitsOf(policy) {
  if (!policy || policy.IsDisabled) return null;
  const age = Number.isFinite(policy.MaxParentalRating) ? policy.MaxParentalRating : null;
  // Words that hide or allow titles are this home's own: the other Kinos do not know them, so nothing can be promised.
  if (policy.BlockedTags?.length || policy.AllowedTags?.length) return null;
  const blocked = policy.BlockUnratedItems || [];
  return { age, play: policy.EnableMediaPlayback !== false, unrated: age === null && !blocked.includes("Movie") && !blocked.includes("Series") };
}

export function createReaders({ kinoUrl, hub, catalog, picture, watch = null, get = fetch, now = Date.now }) {
  const users = new Map();   // session → { user, until }
  const strangers = createRateLimit({ windowMs: 60_000, max: 30 });

  async function who(req) {
    const token = req.headers["x-kino-token"];
    if (typeof token !== "string" || !TOKEN.test(token)) throw new HttpError(401, "Connecte-toi à ton serveur Kino.");
    const known = users.get(token);
    if (known?.until > now()) return known.user;
    if (!known) strangers(req.headers["x-real-ip"] || req.socket?.remoteAddress || "");
    const res = await get(`${kinoUrl}/Users/Me`, { headers: { Authorization: `MediaBrowser Token="${token}"` }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (res?.status === 401) { users.delete(token); throw new HttpError(401, "Ta session a expiré : reconnecte-toi."); }
    if (!res?.ok) throw new HttpError(503, "Le serveur Kino ne répond pas.");
    const me = await res.json();
    const user = { id: String(me.Id).replace(/-/g, "").toLowerCase(), admin: Boolean(me.Policy?.IsAdministrator), limits: limitsOf(me.Policy) };
    if (users.size >= 500) users.clear();
    users.set(token, { user, until: now() + KNOWN_MS });
    return user;
  }

  // ---------- Pictures: an <img> cannot carry the session, so its address carries a mark only we can make ----------

  const sign = (n, what, tag) => createHmac("sha256", catalog.secret).update(`${n} ${what} ${tag}`).digest("base64url").slice(0, 22);
  const addressOf = (row, what) => (row.body[what] ? `/federation-api/picture/${row.n}/${what}/${row.body[what]}?k=${sign(row.n, what, row.body[what])}` : "");

  async function pictureFor(n, what, tag, key) {
    const good = sign(n, what, tag);
    if (typeof key !== "string" || key.length !== good.length || !timingSafeEqual(Buffer.from(key), Buffer.from(good))) throw new HttpError(404, "Adresse inconnue.");
    const row = catalog.row(Number(n));
    const found = row && row.body[what] === tag ? await picture(row, what) : null;
    if (!found) throw new HttpError(404, "Adresse inconnue.");
    return found;
  }

  // ---------- Pages ----------

  /** The members as they are now: id → { name, away, lost }. */
  function places() {
    const all = new Map();
    for (const l of hub.links()) {
      const at = catalog.placeOf(l.kino, l.fed)?.at || 0;
      const seen = Math.max(at, all.get(l.kino)?.at || 0);
      all.set(l.kino, { name: l.name, at: seen, away: l.silent || now() - seen > LATE_MS, lost: now() - seen > LOST_MS });
    }
    return all;
  }

  function card(n, where) {
    const row = catalog.row(n);
    if (!row) return null;
    const copies = catalog.copies(row.work).filter((c) => where.has(c.kino));
    if (!copies.length) return null;
    // Shown as told by a Kino that answers, if there is one.
    const best = copies.find((c) => !where.get(c.kino).away) || copies[0];
    const t = best.body;
    return {
      kino: best.kino, id: t.id, kind: t.kind, title: t.title, year: t.year, mins: t.mins, seasons: t.seasons.filter(([s]) => s).length || t.seasons.length,
      colour: t.colour, poster: addressOf(best, "poster"), back: addressOf(best, "back"),
      names: copies.map((c) => where.get(c.kino).name), away: copies.every((c) => where.get(c.kino).away), lost: copies.every((c) => where.get(c.kino).lost),
    };
  }

  const list = (user, filters, from, size) => {
    const found = catalog.search({ ...filters, ...user.limits }), where = places();
    return { total: found.length, next: from + size < found.length ? from + size : null, items: found.slice(from, from + size).map((n) => card(n, where)).filter(Boolean) };
  };

  function recent(user) {
    const where = places(), items = [];
    for (const n of catalog.search({ sort: "recent", ...user.limits }).slice(0, RECENT * 20)) {
      const c = card(n, where);
      if (c && !c.lost) items.push(c);
      if (items.length === RECENT) break;
    }
    return items;
  }

  function title(user, kino, id) {
    const row = catalog.find(kino, id), where = places();
    const gone = () => new HttpError(404, "Ce titre n’est plus partagé.");
    if (!row || !where.has(kino)) throw gone();
    // The same rule as the lists: what may not be seen there has no page either.
    if (!catalog.suits(row.work, user.limits)) throw gone();
    const t = row.body;
    return {
      ...t, kino, play: Boolean(watch) && user.limits.play, marks: watch ? watch.marksOf(user, row.work) : [], poster: addressOf(row, "poster"), back: addressOf(row, "back"), here: catalog.owned(row.work),
      copies: catalog.copies(row.work).filter((c) => where.has(c.kino)).map((c) => ({
        kino: c.kino, id: c.id, name: where.get(c.kino).name, away: where.get(c.kino).away, width: c.body.width, range: c.body.range, audio: c.body.audio, subs: c.body.subs,
      })),
    };
  }

  const going = (user) => { const where = places(); return (watch ? watch.started(user) : []).flatMap(({ n, place }) => { const c = card(n, where); return c ? [{ ...c, place }] : []; }); };

  /** The routes below /shared. */
  async function route(req, parts, query, input) {
    const user = await who(req);
    const open = Boolean(user.limits) && (user.admin || hub.opened(user.id));
    const [what, kino, id, ...rest] = parts;
    if (!what) return { on: open && hub.links().length > 0 };
    if (!open) throw new HttpError(403, "L’administrateur n’a pas ouvert les titres des autres Kino à ce compte.");
    if (input) {
      if (kino || !watch) throw new HttpError(404, "Adresse inconnue.");
      if (what === "seen") return watch.setSeen(user, input);
      if (!user.limits.play) throw new HttpError(403, "La lecture n’est pas permise sur ce compte.");
      if (what === "play") return watch.play(user, input);
      if (what === "beat") return watch.beat(user, input);
      throw new HttpError(404, "Adresse inconnue.");
    }
    if (what === "started" && !kino) return { items: going(user) };
    if (what === "recent" && !kino) return { items: recent(user) };
    if (what === "titles" && !kino) {
      const pick = (name, from) => (from.includes(query.get(name)) ? query.get(name) : undefined);
      const from = Number(query.get("from")) || 0;
      if (!Number.isSafeInteger(from) || from < 0) throw new HttpError(400, "Demande illisible.");
      return list(user, {
        kind: pick("kind", ["film", "serie"]), show: pick("show", ["short", "hdr"]), sort: pick("sort", ["recent", "year", "title", "length"]),
        genre: (query.get("genre") || "").slice(0, 60), q: (query.get("q") || "").slice(0, 100),
      }, from, PAGE);
    }
    if (what === "title" && kino && id && !rest.length) return title(user, kino, id);
    throw new HttpError(404, "Adresse inconnue.");
  }

  return { route, picture: pictureFor };
}
