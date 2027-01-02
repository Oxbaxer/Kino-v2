// What we lend for playing. Another Kino asks to play a title (play): if it is shared and there is room, it gets a ticket. With it, it asks for
// pieces of the film, and each one is checked again (check) before nginx sends it: a sharing that is cut stops at the next piece.
// Tickets are kept in memory only: after a restart the viewer's Kino asks for another.
import { randomBytes } from "node:crypto";
import { describePlay, pieceAt, readMaster, readPieces, readProfile, remakesPicture, soundRange, writeMaster, writePieces } from "./streams.mjs";

export const LEND = { most: 3, each: 2, rate: 20, convert: true };   // films at once in the federation, for one Kino; Mbit/s; whether we convert. 0: no limit
const HELD_MS = 3 * 60_000;       // a place is given back when nothing is heard for this long…
const KEPT_MS = 6 * 3_600_000;    // …but the ticket still works after a long pause, if there is room
const LEAVING_MS = 30_000;        // replaced by another (sound, quality): what is on its way still arrives
const SURE_MS = 15_000;           // the library is asked again after this long
const MOST_TICKETS = 2_000;
const MOST_EACH = 100;             // one Kino cannot take all the tickets
const FULL_SPEED = 1_000;         // Mbit/s, when there is no limit
const ROOM_TO_BREATHE = 1.5;      // a film is sent a little faster than it plays

/** The limits of a federation, in their only accepted shape. */
export function readLend(raw, old = LEND) {
  const number = (value, kept, max) => (Number.isSafeInteger(value) && value >= 0 && value <= max ? value : kept);
  return { most: number(raw?.most, old.most, 100), each: number(raw?.each, old.each, 100), rate: number(raw?.rate, old.rate, FULL_SPEED), convert: typeof raw?.convert === "boolean" ? raw.convert : old.convert };
}

/** @param lends (kino, fed) → the federation when that Kino may take something from it now, else null */
export function createLender({ shared, lends, now = Date.now }) {
  const tickets = new Map();
  const held = (t) => !t.leaving && now() - t.heard < HELD_MS;

  /** Whether one more film may start, or go on after a long pause. */
  function room(kino, group, but) {
    const { most, each } = readLend(group.lend);
    const on = [...tickets.values()].filter((t) => t !== but && t.fed === group.id && held(t));
    return (!most || on.length < most) && (!each || on.filter((t) => t.kino === kino).length < each);
  }

  async function play(kino, group, data) {
    const old = tickets.get(String(data.instead));
    const instead = old?.kino === kino ? old : null;
    if (tickets.size >= MOST_TICKETS || [...tickets.values()].filter((t) => t.kino === kino).length >= MOST_EACH || !room(kino, group, instead)) return [409, null];
    const lend = readLend(group.lend);
    const asked = Number.isSafeInteger(data.rate) && data.rate >= 100_000 ? data.rate : Infinity;
    const rate = Math.min(asked, (lend.rate || FULL_SPEED) * 1e6);
    const profile = readProfile(data.screen, rate);
    if (!profile) return [400, null];
    const title = await shared.toPlay(String(data.title), group.libraries, Array.isArray(data.episode) ? data.episode : null);
    if (title === undefined) return [503, null];
    if (!title) return [403, null];
    const device = `kino-${randomBytes(8).toString("hex")}`;
    const track = (value) => (Number.isSafeInteger(value) && value >= -1 && value < 10_000 ? value : undefined);
    const got = await shared.prepare(title.id, group.libraries, { device, profile, rate, audio: track(data.audio), subs: track(data.subs), at: Number.isFinite(data.at) && data.at > 0 ? Math.round(data.at) : 0 });
    if (got === undefined) return [503, null];
    if (got === null) return [403, null];
    const { source, session, segments } = got;
    const mode = source?.SupportsDirectPlay ? "file" : source?.SupportsTranscoding && source.TranscodingUrl && (lend.convert || !remakesPicture(source)) ? "hls" : "";
    const described = mode && describePlay(source, got.item, segments, mode);
    if (!described) return [406, null];
    // Asked again after waiting: cut meanwhile, or the last place was taken.
    if (!lends(kino, group.id)) return [403, null];
    if (!room(kino, group, instead)) return [409, null];
    if (instead) drop(instead);
    const ticket = {
      id: randomBytes(32).toString("base64url"), kino, fed: group.id, libraries: group.libraries.join(), item: title.id, name: title.name, episode: title.episode || null, source: source.Id, box: source.Container, mode, device, session,
      rate: lend.rate ? Math.round((rate * ROOM_TO_BREATHE) / 8) : 0, list: mode === "hls" ? source.TranscodingUrl : "", master: null, pieces: null,
      subs: new Set(described.subs.filter((s) => s.how === "file").map((s) => s.index)), began: now(), heard: now(), sure: now(), leaving: 0,
    };
    tickets.set(ticket.id, ticket);
    return [200, { ticket: ticket.id, ...described }];
  }

  /** It no longer holds a place; the conversion stops. */
  function drop(t) {
    if (t.leaving) return;
    t.leaving = now();
    if (t.mode === "hls") shared.stopConversion(t.device, t.session);
  }

  const mineOf = (kino, id) => { const t = tickets.get(String(id)); return t?.kino === kino ? t : null; };
  /** The viewer is still there, perhaps with the film paused. */
  async function still(kino, id) {
    const t = mineOf(kino, id);
    return t && (await allowed(t)) === 200 ? [200, null] : [403, null];
  }
  const stop = (kino, id) => { const t = mineOf(kino, id); if (t) drop(t); return [200, null]; };

  /** 200; 403: no longer lent; 503: no room any more, or our server does not answer. */
  async function allowed(t) {
    const group = lends(t.kino, t.fed);
    // Other libraries now: this title may no longer be among them.
    if (!group) { drop(t); tickets.delete(t.id); return 403; }
    if (t.leaving) return now() - t.leaving < LEAVING_MS ? 200 : 403;
    if (now() - t.sure > SURE_MS || group.libraries.join() !== t.libraries) {
      const holds = await shared.holds(t.item, group.libraries);
      if (!holds) { drop(t); tickets.delete(t.id); return 403; }
      t.sure = now(); t.libraries = group.libraries.join();
    }
    if (!held(t) && !room(t.kino, group, t)) return 503;
    t.heard = now();
    return 200;
  }

  /** nginx asks where a piece is before sending it: { status, target?, rate? }. A file is named « file » once, then « part » for each of its parts. */
  async function check(id, piece, range) {
    const t = tickets.get(String(id));
    if (!t) return { status: 403 };
    const sub = /^sub\/(\d{1,4})\.vtt$/.exec(piece)?.[1];
    let target = null;
    if (t.mode === "file" && (piece === "file" || (piece === "part" && soundRange(range)))) target = `/Videos/${t.item}/stream.${t.box}?Static=true&mediaSourceId=${t.source}`;
    else if (sub && t.subs.has(Number(sub))) target = `/Videos/${t.item}/${t.source}/Subtitles/${Number(sub)}/0/Stream.vtt`;
    else if (piece.startsWith("seg/") && t.mode === "hls") target = (await pieces(t)) && pieceAt(t.item, t.pieces, piece);
    if (!target) return { status: 403 };
    const status = await allowed(t);
    return status === 200 ? { status, target, rate: sub ? 0 : t.rate } : { status };
  }

  /** The list of pieces, asked once. */
  async function pieces(t) {
    t.reading ??= (async () => {
      const master = readMaster(await shared.playlist(t.list, t.device));
      const found = master && readPieces(await shared.playlist(`/videos/${t.item}/main.m3u8?${master.query}`, t.device));
      if (found) { t.master = master.info; t.pieces = found; }
    })().finally(() => { t.reading = null; });
    if (!t.pieces) await t.reading;
    return t.pieces;
  }
  /** The lists themselves, in our words: { status, body? }. */
  async function playlist(id, piece) {
    const t = tickets.get(String(id));
    if (!t || t.mode !== "hls" || !["master.m3u8", "main.m3u8"].includes(piece)) return { status: 403 };
    const status = await allowed(t);
    if (status !== 200) return { status };
    if (!(await pieces(t))) return { status: 503 };
    return { status: 200, body: piece === "master.m3u8" ? writeMaster(t.master) : writePieces(t.pieces) };
  }

  /** Who plays what now, for the administrator: the Kino, never the person. */
  const playing = (fed) => [...tickets.values()].filter((t) => t.fed === fed && held(t)).map((t) => ({ kino: t.kino, title: t.name, episode: t.episode, began: t.began, converts: t.mode === "hls" }));

  /** Every minute: what is over is forgotten, what is silent stops being converted. */
  function tidy() {
    for (const t of tickets.values()) {
      if (t.leaving ? now() - t.leaving > LEAVING_MS : now() - t.heard > KEPT_MS) { drop(t); tickets.delete(t.id); continue; }
      if (!held(t) && t.mode === "hls" && t.quiet !== t.heard) { t.quiet = t.heard; shared.stopConversion(t.device, t.session); }
    }
  }

  return { play, still, stop, check, playlist, playing, tidy };
}
