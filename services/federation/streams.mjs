// What two Kinos say about a film being played: what the viewer's screen can read (readProfile), how the film is sent (describePlay, readPlay),
// and the list of its pieces. The other Kino only ever names a piece (« seg/12.ts »): the addresses of our server are made here, and stay here.
// Everything from outside is rebuilt field by field: some of it ends up in the command that converts the film. Pure functions.
import { text } from "./titles.mjs";

export const TICKS = 10_000_000;
export const SLICE = 4_194_304;   // a lent file is read by parts of this size (slice, in installation/web.conf), each one allowed again
export const PIECE = /^(?:file|master\.m3u8|main\.m3u8|seg\/(?:init|\d{1,6})\.(?:ts|mp4)|sub\/\d{1,4}\.vtt)$/;
const FILES = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/mp4", webm: "video/webm", mkv: "video/x-matroska", ts: "video/mp2t" };
const WORDS = /^[a-z0-9][a-z0-9_, -]{0,299}$/i;
const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);
const int = (value, min, max) => (Number.isSafeInteger(value) && value >= min && value <= max ? value : null);

// ---------- What a screen reads ----------

const TESTS = ["Equals", "NotEquals", "LessThanEqual", "GreaterThanEqual", "EqualsAny"];
const ABOUT = ["AudioChannels", "AudioBitrate", "AudioProfile", "AudioSampleRate", "AudioBitDepth", "Width", "Height", "VideoBitDepth", "VideoBitrate", "VideoFramerate", "VideoLevel", "VideoProfile", "VideoRangeType", "IsAnamorphic", "RefFrames"];
const words = (value) => (typeof value === "string" && WORDS.test(value) ? value : "");

/** The description of a screen (a Jellyfin device profile), keeping only what can choose a format. null when nothing is left. */
export function readProfile(raw, rate) {
  const named = (value, keys) => { const made = {}; for (const k of keys) { made[k] = words(value?.[k]); if (!made[k]) return null; } return made; };
  const direct = list(raw?.DirectPlayProfiles, 10).map((p) => named(p, ["Container", "VideoCodec", "AudioCodec"])).filter(Boolean).map((p) => ({ ...p, Type: "Video" }));
  const hls = list(raw?.TranscodingProfiles, 4).flatMap((p) => {
    const made = named(p, ["VideoCodec", "AudioCodec"]);
    if (!made || !["ts", "mp4"].includes(p.Container)) return [];
    return [{ ...made, Container: p.Container, Type: "Video", Context: "Streaming", Protocol: "hls", MaxAudioChannels: String(int(Number(p.MaxAudioChannels), 1, 8) || 2), MinSegments: p.MinSegments === "2" ? "2" : "1", BreakOnNonKeyFrames: true }];
  });
  const codecs = list(raw?.CodecProfiles, 20).flatMap((p) => {
    const codec = words(p?.Codec);
    const conditions = list(p?.Conditions, 20).filter((c) => TESTS.includes(c?.Condition) && ABOUT.includes(c.Property) && typeof c.Value === "string" && /^[a-z0-9][a-z0-9 |/_.-]{0,199}$/i.test(c.Value))
      .map((c) => ({ Condition: c.Condition, Property: c.Property, Value: c.Value, IsRequired: c.IsRequired === true }));
    return codec && conditions.length && ["Video", "VideoAudio"].includes(p.Type) ? [{ Type: p.Type, Codec: codec, Conditions: conditions }] : [];
  });
  const subs = list(raw?.SubtitleProfiles, 20).filter((p) => /^[a-z0-9_]{1,20}$/i.test(p?.Format || "") && ["External", "Encode", "Embed"].includes(p.Method)).map((p) => ({ Format: p.Format, Method: p.Method }));
  if (!hls.length) return null;
  return { Name: "Kino", MaxStreamingBitrate: rate, MaxStaticBitrate: rate, DirectPlayProfiles: direct, TranscodingProfiles: hls, ContainerProfiles: [], CodecProfiles: codecs, SubtitleProfiles: subs };
}

/** Whether the picture itself is made again, which is the heavy part; changing the box or the sound is light. */
export function remakesPicture(source) {
  const why = /[?&]TranscodeReasons=([^&]*)/i.exec(source.TranscodingUrl || "")?.[1] || "";
  return !why || decodeURIComponent(why).split(",").some((r) => !/^(?:ContainerNotSupported|Audio|SecondaryAudio|DirectPlayError)/.test(r));
}

// ---------- The pieces of a converted film ----------

/** Out of an address of our server: the key, which goes in a header instead. */
export const withoutKey = (query) => query.split("&").filter((p) => p && !/^api_?key=/i.test(p)).join("&");

/** The first picture quality of a « master » list: { info, query }; null when there is none. */
export function readMaster(body) {
  const lines = String(body).split(/\r?\n/);
  const i = lines.findIndex((l) => l.startsWith("#EXT-X-STREAM-INF:"));
  const [, query] = /^main\.m3u8\?(.+)$/.exec(lines[i + 1] || "") || [];
  return i >= 0 && query ? { info: lines[i], query: withoutKey(query) } : null;
}
export const writeMaster = (info) => `#EXTM3U\n${info}\nmain.m3u8\n`;

const SEGMENT = /^hls1\/main\/(-1|\d{1,6})\.(ts|mp4)\?(.+)$/;
/** A list of pieces: { ext, query, head, times: [[start, length] in ticks] }; null when it is not one. The query is the same for all, but for the times. */
export function readPieces(body) {
  const made = { ext: "", query: "", init: false, times: [], seconds: [] };
  let last = 0;
  for (const line of String(body).split(/\r?\n/)) {
    if (line.startsWith("#EXTINF:")) { last = Number.parseFloat(line.slice(8)) || 0; continue; }
    const at = line.startsWith("#EXT-X-MAP:") ? /URI="([^"]+)"/.exec(line)?.[1] : line.startsWith("#") || !line ? null : line;
    if (!at) continue;
    const [, n, ext, query] = SEGMENT.exec(at) || [];
    const time = /&runtimeTicks=(\d+)&actualSegmentLengthTicks=(\d+)$/i.exec(query || "");
    if (!time || (made.ext && made.ext !== ext)) return null;
    made.ext = ext;
    made.query ||= withoutKey(query.slice(0, time.index));
    if (n === "-1") { made.init = true; continue; }
    if (Number(n) !== made.times.length) return null;
    made.times.push([Number(time[1]), Number(time[2])]);
    made.seconds.push(last);
  }
  return made.times.length ? made : null;
}
export function writePieces({ ext, init, seconds }) {
  const head = ["#EXTM3U", "#EXT-X-PLAYLIST-TYPE:VOD", `#EXT-X-VERSION:${init ? 7 : 3}`, `#EXT-X-TARGETDURATION:${Math.ceil(Math.max(...seconds))}`, "#EXT-X-MEDIA-SEQUENCE:0", ...(init ? [`#EXT-X-MAP:URI="seg/init.${ext}"`] : [])];
  return `${[...head, ...seconds.flatMap((s, i) => [`#EXTINF:${s.toFixed(6)},`, `seg/${i}.${ext}`]), "#EXT-X-ENDLIST"].join("\n")}\n`;
}
/** A list told by another Kino, written again in our words: it can only name pieces of its film, never another address. Null when it is not one. */
export function readTold(piece, body) {
  const lines = String(body).split(/\r?\n/).filter(Boolean);
  if (lines[0] !== "#EXTM3U") return null;
  if (piece === "master.m3u8") return lines.length === 3 && /^#EXT-X-STREAM-INF:[\w=",./ -]{1,600}$/.test(lines[1]) && lines[2] === "main.m3u8" ? writeMaster(lines[1]) : null;
  const made = { ext: "", init: false, seconds: [] };
  let last = 0;
  for (const line of lines) {
    if (line.startsWith("#EXTINF:")) { last = Number.parseFloat(line.slice(8)); continue; }
    if (line.startsWith("#") && !line.startsWith("#EXT-X-MAP:")) continue;   // the others are ours to write
    const [, n, ext] = /^(?:#EXT-X-MAP:URI=")?seg\/(init|\d{1,6})\.(ts|mp4)"?$/.exec(line) || [];
    if (!ext || (made.ext && made.ext !== ext)) return null;
    made.ext = ext;
    if (n === "init") { made.init = true; continue; }
    if (Number(n) !== made.seconds.length || !(last > 0 && last < 600)) return null;
    made.seconds.push(last);
  }
  return made.seconds.length ? writePieces(made) : null;
}
/** Where a piece is on our server; null when there is no such piece. */
export function pieceAt(item, pieces, name) {
  const [, n, ext] = /^seg\/(init|\d{1,6})\.(ts|mp4)$/.exec(name) || [];
  if (!n || ext !== pieces.ext || (n === "init" ? !pieces.init : !pieces.times[n])) return null;
  const [start, length] = n === "init" ? [0, 0] : pieces.times[n];
  return `/videos/${item}/hls1/main/${n === "init" ? -1 : n}.${ext}?${pieces.query}&runtimeTicks=${start}&actualSegmentLengthTicks=${length}`;
}

/** The part of a file asked for, when it is one that may be sent at once. */
export function soundRange(range) {
  const [, from, to] = /^bytes=(\d{1,15})-(\d{1,15})$/.exec(range || "") || [];
  return Boolean(to) && Number(to) >= Number(from) && Number(to) - Number(from) < SLICE;
}

// ---------- How a film is sent, in our words ----------

const HOW = { External: "file", Encode: "burn", Embed: "inside" };

/** From our server's own words to those of the protocol. */
export function describePlay(source, item, segments, mode) {
  const streams = source.MediaStreams || [];
  const track = (s) => ({ index: s.Index, lang: s.Language, codec: s.Codec, default: s.IsDefault === true });
  return readPlay({
    mode, box: source.Container, seconds: Math.round((source.RunTimeTicks || item?.RunTimeTicks || 0) / TICKS), width: streams.find((s) => s.Type === "Video")?.Width,
    audio: streams.filter((s) => s.Type === "Audio").map((s) => ({ ...track(s), channels: s.Channels })),
    subs: streams.filter((s) => s.Type === "Subtitle").map((s) => ({ ...track(s), forced: s.IsForced === true, sdh: s.IsHearingImpaired === true, image: s.IsTextSubtitleStream === false, how: HOW[s.DeliveryMethod] })),
    chapters: (item?.Chapters || []).map((c) => [Math.round((c.StartPositionTicks || 0) / TICKS), c.Name]),
    marks: (segments || []).map((s) => [s.Type, Math.round(s.StartTicks / TICKS), Math.round(s.EndTicks / TICKS)]),
  });
}

/** The same, from anywhere, in its only accepted shape; null when it cannot be played. */
export function readPlay(p) {
  if (!p || typeof p !== "object" || !["file", "hls"].includes(p.mode) || (p.mode === "file" && !Object.hasOwn(FILES, p.box))) return null;
  const word = (value, max) => (typeof value === "string" && /^[\w-]+$/.test(value) ? value.slice(0, max).toLowerCase() : "");
  const index = (t) => int(t?.index, 0, 9_999) !== null;
  const track = (t) => ({ index: t.index, lang: word(t.lang, 8), codec: word(t.codec, 20), default: t.default === true });
  return {
    mode: p.mode, box: p.mode === "file" ? p.box : "", type: p.mode === "file" ? FILES[p.box] : "application/x-mpegURL",
    seconds: int(p.seconds, 1, 400_000) || 0, width: int(p.width, 1, 20_000) || 0,
    audio: list(p.audio, 60).filter(index).map((t) => ({ ...track(t), channels: int(t.channels, 1, 64) || 0 })),
    subs: list(p.subs, 200).filter(index).map((t) => ({ ...track(t), forced: t.forced === true, sdh: t.sdh === true, image: t.image === true, how: Object.values(HOW).includes(t.how) ? t.how : "" })),
    chapters: list(p.chapters, 300).filter((c) => Array.isArray(c) && int(c[0], 0, 400_000) !== null).map(([at, name]) => [at, text(name, 120)]),
    marks: list(p.marks, 50).filter((m) => Array.isArray(m) && ["Intro", "Outro", "Recap", "Preview", "Commercial"].includes(m[0]) && int(m[1], 0, 400_000) !== null && int(m[2], m[1], 400_000) !== null).map(([kind, from, to]) => [kind, from, to]),
  };
}

/** What kind of thing a piece is, said by us and not by who sends it. */
export function typeOf(piece, file) {
  if (piece === "file") return file;
  if (piece.endsWith(".m3u8")) return "application/vnd.apple.mpegurl";
  return { vtt: "text/vtt; charset=utf-8", ts: "video/mp2t", mp4: "video/mp4" }[piece.split(".").pop()];
}
