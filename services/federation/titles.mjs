// A title as Kinos tell it to each other: made from what our server says (describe), checked when it comes from another Kino (readTitle).
// Nothing of where the files are, of who watches, or of what was seen ever leaves. Pure functions.
const ID = /^[0-9a-f]{32}$/;
const TAG = /^[\w-]{1,32}$/;
const COLOUR = /^#[0-9a-f]{6}$/;
const LANG = /^[a-z]{2,3}$/;
const EPISODES = 3_000;
const NAMES = 60_000;   // letters of episode names in one series: a title always fits in a message
const DAY_MS = 86_400_000;

/** One line of text from anywhere: no control character, nothing that turns the writing around, cut at `max`. */
export function text(value, max) {
  if (typeof value !== "string") return "";
  const line = value.slice(0, max * 4).replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();
  return [...line].slice(0, max).join("").trim();
}
const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);
const whole = (value, max) => (Number.isSafeInteger(value) && value >= 0 && value <= max ? value : 0);
const number = (value, shape) => (typeof value === "string" && shape.test(value) ? value : "");

/** For searching and sorting: no accent, no capital, no punctuation. */
export const fold = (value) => String(value).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// ---------- Ages ----------

const AGES = {
  u: 0, g: 0, tp: 0, t: 0, al: 0, l: 0, "tous publics": 0, "public averti": 0, "tv-y": 0, "tv-g": 0,
  "tv-y7": 7, "tv-y7-fv": 7, pg: 10, "tv-pg": 10, "pg-13": 13, "tv-14": 14, m: 15, "tv-ma": 17, r: 17, "nc-17": 18, x: 18, xxx: 18,
};
/** The age a mark stands for (« FR-12 », « PG-13 », « TV-MA »), or null when it is unknown: then it counts as unsuitable. */
export function ageOf(cert) {
  const mark = text(cert, 30).toLowerCase();
  if (!mark) return null;
  if (Object.hasOwn(AGES, mark)) return AGES[mark];
  const [, country, rest] = /^([a-z]{2})[-: ](.+)$/.exec(mark) || [null, "", mark];
  if (Object.hasOwn(AGES, rest)) return rest === "r" && country !== "us" ? 18 : AGES[rest];
  const age = /^\D{0,4}(\d{1,2})\D{0,3}$/.exec(rest);
  return age && Number(age[1]) <= 21 ? Number(age[1]) : null;
}

/** Two copies with the same key are the same work. Without a number of TMDb or IMDb a title stays alone: better twice than wrongly joined. */
export const workOf = (t, kino) => (t.tmdb ? `${t.kind}:t${t.tmdb}` : t.imdb ? `${t.kind}:${t.imdb}` : `${kino}:${t.id}`);

// ---------- From our server ----------

const SET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~";
/** The average colour of a picture, read in its BlurHash. */
function colourOf(hash) {
  if (typeof hash !== "string" || hash.length < 6) return "";
  const n = [...hash.slice(2, 6)].reduce((v, c) => v * 83 + SET.indexOf(c), 0);
  return n >= 0 && n <= 0xffffff ? `#${n.toString(16).padStart(6, "0")}` : "";
}
const minutes = (ticks) => Math.round((Number(ticks) || 0) / 600_000_000);

/** A film or a series of our server, with its episodes, as the others will see it. */
export function describe(item, episodes = []) {
  const serie = item.Type === "Series";
  const streams = (item.MediaSources?.[0]?.MediaStreams || item.MediaStreams || []);
  const video = streams.find((s) => s.Type === "Video");
  const langs = (type) => [...new Set(streams.filter((s) => s.Type === type).map((s) => String(s.Language || "").toLowerCase()).filter((l) => LANG.test(l) && l !== "und"))];
  const people = item.People || [];
  const seasons = new Map();
  for (const e of episodes) {
    const s = e.ParentIndexNumber ?? 1;
    if (!seasons.has(s)) seasons.set(s, []);
    seasons.get(s).push([e.IndexNumber ?? 0, String(e.Name || ""), minutes(e.RunTimeTicks)]);
  }
  const tag = item.ImageTags?.Primary;
  return readTitle({
    id: item.Id, kind: serie ? "serie" : "film", title: item.Name, original: item.OriginalTitle, year: item.ProductionYear, line: item.Overview,
    genres: item.Genres, by: people.find((p) => p.Type === "Director")?.Name, cast: people.filter((p) => p.Type === "Actor").map((p) => p.Name),
    cert: item.OfficialRating, mins: minutes(item.RunTimeTicks), added: Date.parse(item.DateCreated) || 0,
    tmdb: item.ProviderIds?.Tmdb, imdb: item.ProviderIds?.Imdb,
    width: video?.Width, range: /DOVI|Dolby/i.test(video?.VideoRangeType || "") ? "dv" : /HDR|HLG/i.test(`${video?.VideoRangeType || ""}${video?.VideoRange || ""}`) ? "hdr" : "",
    audio: langs("Audio"), subs: langs("Subtitle"), colour: colourOf(item.ImageBlurHashes?.Primary?.[tag]),
    poster: tag?.slice(0, 32), back: item.BackdropImageTags?.[0]?.slice(0, 32),
    seasons: [...seasons].sort(([a], [b]) => (a || 1e6) - (b || 1e6)).map(([s, all]) => [s, all.sort((a, b) => a[0] - b[0])]),
  });
}

// ---------- From anywhere ----------

/** A title in its only accepted shape, whatever was given; null when it is not one. */
export function readTitle(t, now = Date.now()) {
  if (!t || typeof t !== "object" || typeof t.id !== "string" || !ID.test(t.id) || !["film", "serie"].includes(t.kind)) return null;
  const title = text(t.title, 200);
  if (!title) return null;
  const words = (value, max, size) => [...new Set(list(value, max).map((v) => text(v, size)).filter(Boolean))];
  let left = EPISODES, letters = NAMES;
  const named = (name) => { const kept = letters > 0 ? text(name, 120) : ""; letters -= kept.length; return kept; };
  const seasons = t.kind === "serie" ? list(t.seasons, 200).flatMap((s) => {
    if (!Array.isArray(s) || !Number.isSafeInteger(s[0]) || s[0] < 0 || s[0] > 9_999) return [];
    const episodes = list(s[1], left).filter(Array.isArray).map(([ep, name, mins]) => [whole(ep, 99_999), named(name), whole(mins, 6_000)]);
    left -= episodes.length;
    return episodes.length ? [[s[0], episodes]] : [];
  }) : [];
  return {
    id: t.id, kind: t.kind, title, original: text(t.original, 200), year: whole(t.year, 2_200), line: text(t.line, 1_500),
    genres: words(t.genres, 8, 40), by: text(t.by, 80), cast: words(t.cast, 10, 80), cert: text(t.cert, 30),
    mins: whole(t.mins, 6_000), added: Math.min(whole(t.added, Number.MAX_SAFE_INTEGER), now + DAY_MS),
    tmdb: number(t.tmdb, /^[1-9]\d{0,9}$/), imdb: number(t.imdb, /^tt\d{5,12}$/),
    width: whole(t.width, 20_000), range: ["dv", "hdr"].includes(t.range) ? t.range : "",
    audio: list(t.audio, 20).filter((l) => typeof l === "string" && LANG.test(l)), subs: list(t.subs, 40).filter((l) => typeof l === "string" && LANG.test(l)),
    colour: number(t.colour, COLOUR), poster: number(t.poster, TAG), back: number(t.back, TAG), seasons,
  };
}
