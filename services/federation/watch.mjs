// What the people of this Kino play from the others. The film goes: their Kino → our nginx → the screen. The page only gets an address of
// our own (/federation-play/<play>/…); the other Kino's address and ticket stay here, and nginx asks for them at each piece (check).
import { randomBytes } from "node:crypto";
import { HttpError } from "../keys/lib.mjs";
import { PIECE, readPlay, readTold, typeOf } from "./streams.mjs";

const KEPT_MS = 6 * 3_600_000;
const LEAVING_MS = 30_000;
const TELL_MS = 60_000;         // « still watching » goes to the other Kino this often
const PLACE_MS = 60_000;
const MOST = 200;
const SCREEN_MAX = 30_000;
const PLAYED = 12;
const SILENT_MS = 45_000;       // the page says where it is far more often: it was closed without a word
const MINE = 10;                // plays kept for one person: the oldest is ended

export const SAID = {
  silent: "Ce Kino ne répond pas pour l’instant.",
  gone: "Ce titre n’est plus partagé, ou l’autre Kino n’est pas à jour.",
  full: "Ce Kino prête déjà autant de films qu’il le permet. Réessaie plus tard.",
  format: "L’autre Kino ne peut pas envoyer ce titre dans un format que cet écran lit.",
};

export function createWatch({ hub, catalog, marks, placeOf, fetchList, now = Date.now }) {
  const plays = new Map();

  const linkOf = (p) => ({ kino: p.kino, fed: p.fed });
  const tell = (p, kind) => hub.ask(linkOf(p), kind, { ticket: p.ticket });

  /** Starts a title for someone: what the page needs to show it. `instead`: the play this one replaces (another sound, the next episode). */
  async function play(user, input) {
    const row = catalog.find(String(input.kino), String(input.id));
    if (!row || !catalog.suits(row.work, user.limits)) throw new HttpError(404, "Ce titre n’est plus partagé.");
    const serie = row.body.kind === "serie";
    const episode = serie && Array.isArray(input.episode) ? input.episode.slice(0, 2) : null;
    if (serie && !row.body.seasons.some(([s, all]) => s === episode?.[0] && all.some(([e]) => e === episode[1]))) throw new HttpError(404, "Cet épisode n’est plus partagé.");
    if (!input.screen || JSON.stringify(input.screen).length > SCREEN_MAX || plays.size >= MOST) throw new HttpError(400, "Demande illisible.");
    const old = plays.get(String(input.instead));
    const instead = old && old.user === user.id ? old : null;
    const same = instead?.kino === row.kino;
    if (instead && !same) leave(instead);
    for (const p of plays.values()) if (p !== instead && p.user === user.id && p.work === row.work && p.episode.join() === (episode || [0, 0]).join() && now() - p.heard > SILENT_MS) leave(p);
    const answer = await hub.ask({ kino: row.kino, fed: row.fed }, "play", {
      title: row.body.id, ...(episode ? { episode } : {}), screen: input.screen, rate: input.rate, audio: input.audio, subs: input.subs, at: input.at, ...(same ? { instead: instead.ticket } : {}),
    });
    if (!answer || answer.status === 503) throw new HttpError(502, SAID.silent);
    if (answer.status === 409) throw new HttpError(409, SAID.full);
    if (answer.status === 406) throw new HttpError(406, SAID.format);
    const told = answer.status === 200 ? readPlay(answer.data) : null;
    const ticket = answer.data?.ticket;
    if (!told || typeof ticket !== "string" || !/^[\w-]{20,100}$/.test(ticket)) throw new HttpError(404, SAID.gone);
    if (same) instead.leaving = now();
    const mine = [...plays.values()].filter((p) => p.user === user.id && !p.leaving);
    if (mine.length >= MINE) leave(mine[0]);
    const id = randomBytes(32).toString("base64url");
    plays.set(id, { id, user: user.id, open: () => user.admin || hub.opened(user.id), kino: row.kino, fed: row.fed, work: row.work, episode: episode || [0, 0], ticket, file: told.type, seconds: told.seconds, place: null, placeAt: 0, heard: now(), told: now(), gone: false, leaving: 0 });
    return { play: id, url: `/federation-play/${id}/${told.mode === "file" ? "file" : "master.m3u8"}`, ...told };
  }

  function leave(p) {
    if (p.leaving) return;
    p.leaving = now();
    if (!p.gone) tell(p, "stop").catch(() => {});
  }

  async function verify(p) {
    p.told = now();
    const answer = await tell(p, "still");
    if (answer?.status === 403) p.gone = true;
  }

  /** The page says where the film is; `failed`: a piece did not come. Gives whether the other Kino still lends it. */
  async function beat(user, { play: id, at, over, failed }) {
    const p = plays.get(String(id));
    if (!p || p.user !== user.id) return { gone: true };
    p.heard = now();
    if (Number.isFinite(at) && at >= 0) marks.note(p.user, p.work, p.episode, Math.min(at, 400_000), p.seconds, now());
    if (over === true) { leave(p); return { gone: false }; }
    if (!p.gone && now() - p.told > (failed === true ? 2_000 : TELL_MS)) await verify(p);
    return { gone: p.gone };
  }

  /** nginx asks where a piece comes from: { status, url?, host?, ticket?, type? }. */
  async function check(id, piece) {
    const p = plays.get(String(id));
    if (!p || p.gone || !PIECE.test(piece) || (p.leaving && now() - p.leaving > LEAVING_MS) || !p.open()) return { status: 403 };
    const address = hub.addressOf(p.kino, p.fed);
    if (!address) return { status: 403 };
    if (!p.place || p.address !== address || now() - p.placeAt > PLACE_MS) Object.assign(p, { place: await placeOf(address), address, placeAt: now() });
    if (!p.place) return { status: 403 };
    p.heard = now();
    return { status: 200, ...p.place, ticket: p.ticket, type: typeOf(piece, p.file) };
  }

  /** A list of pieces, asked and read here: the page only gets names of pieces, whatever that Kino wrote. { status, body? } */
  async function playlist(id, piece) {
    if (!["master.m3u8", "main.m3u8"].includes(piece)) return { status: 403 };
    const ok = await check(id, piece);
    if (ok.status !== 200) return ok;
    const told = await fetchList(plays.get(String(id)).address, piece, ok.ticket);
    const body = told && readTold(piece, told);
    return body ? { status: 200, body } : { status: 404 };
  }

  /** That Kino says that something changed at its place: is what we play from it still lent? */
  const fresh = (kino) => Promise.all([...plays.values()].filter((p) => p.kino === kino && !p.leaving && !p.gone).map(verify));

  function tidy() {
    for (const p of plays.values()) if (p.leaving ? now() - p.leaving > LEAVING_MS : now() - p.heard > KEPT_MS) { leave(p); plays.delete(p.id); }
  }

  // ---------- What was seen ----------

  const wanted = (row, list) => (row.body.kind === "film" ? [[0, 0]] : (Array.isArray(list) ? list.slice(0, 3_000) : []).filter((x) => Array.isArray(x) && row.body.seasons.some(([s, all]) => s === x[0] && all.some(([e]) => e === x[1]))));
  function setSeen(user, { kino, id, list, on }) {
    const row = catalog.find(String(kino), String(id));
    if (!row || !catalog.suits(row.work, user.limits)) throw new HttpError(404, "Ce titre n’est plus partagé.");
    marks.set(user.id, row.work, wanted(row, list), on === true, now());
    return { marks: marks.of(user.id, row.work) };
  }

  /** The place to go on from in a work, or null: { s, e, at, length, name }. */
  function placeIn(t, m) {
    if (t.kind === "film") return m.at > 0 ? { s: 0, e: 0, at: m.at, length: m.length, name: "" } : null;
    const all = t.seasons.filter(([s]) => s > 0 || m.s === 0).flatMap(([s, list]) => list.map(([e, name, mins]) => ({ s, e, name, length: mins * 60 })));
    const i = all.findIndex((x) => x.s === m.s && x.e === m.e);
    if (i < 0) return null;
    if (m.at > 0) return { ...all[i], at: m.at, length: m.length || all[i].length };
    return m.done && all[i + 1] ? { ...all[i + 1], at: 0 } : null;
  }
  /** What this person has started and can go on with: [{ n, place }], n being a copy in our catalogue. */
  function started(user) {
    return marks.latest(user.id, 60).flatMap((m) => {
      const copy = !catalog.owned(m.work) && catalog.suits(m.work, user.limits) ? catalog.copies(m.work)[0] : null;
      const place = copy && placeIn(copy.body, m);
      return place ? [{ n: copy.n, place }] : [];
    }).slice(0, PLAYED);
  }

  return { play, beat, check, playlist, fresh, tidy, setSeen, started, marksOf: (user, work) => marks.of(user.id, work) };
}
