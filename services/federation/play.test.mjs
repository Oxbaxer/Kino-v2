// Playing a title of another Kino, without a network nor a real server: node --test services/federation
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createLender, readLend } from "./lend.mjs";
import { createMarks, settleMarks } from "./marks.mjs";
import { createShared } from "./shared.mjs";
import { describePlay, PIECE, pieceAt, readMaster, readPieces, readPlay, readProfile, readTold, remakesPicture, writeMaster, SLICE, soundRange, typeOf, writePieces } from "./streams.mjs";
import { createWatch } from "./watch.mjs";
import { createServer } from "node:http";
import { fetchList, placeOf } from "./wire.mjs";

const ITEM = "1".repeat(32), FILMS = "a".repeat(32);
const SCREEN = { DirectPlayProfiles: [{ Container: "mp4,m4v", Type: "Video", VideoCodec: "h264", AudioCodec: "aac" }], TranscodingProfiles: [{ Container: "ts", VideoCodec: "h264", AudioCodec: "aac", MaxAudioChannels: "2" }] };
const query = "DeviceId=d&MediaSourceId=m&ApiKey=SECRET&VideoCodec=h264";
const MASTER = `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1x1\nmain.m3u8?${query}\n`;
const MAIN = `#EXTM3U\n#EXT-X-MAP:URI="hls1/main/-1.mp4?${query}&runtimeTicks=0&actualSegmentLengthTicks=0"\n${[0, 1, 2].map((i) => `#EXTINF:3.0, nodesc\nhls1/main/${i}.mp4?${query}&runtimeTicks=${i * 3}&actualSegmentLengthTicks=3`).join("\n")}\n#EXT-X-ENDLIST\n`;

test("what a screen says it reads keeps only known words", () => {
  const p = readProfile({
    ...SCREEN, Evil: "x", TranscodingProfiles: [{ ...SCREEN.TranscodingProfiles[0], Protocol: "http", MaxAudioChannels: "999", Extra: 1 }, { Container: "../x", VideoCodec: "h264", AudioCodec: "aac" }],
    CodecProfiles: [{ Type: "Video", Codec: "h264", Conditions: [{ Condition: "EqualsAny", Property: "VideoProfile", Value: "high|main" }, { Condition: "Equals", Property: "Path", Value: "x" }, { Condition: "Equals", Property: "Width", Value: "1; rm" }] }],
    SubtitleProfiles: [{ Format: "vtt", Method: "External" }, { Format: "-i x", Method: "Encode" }],
  }, 5);
  assert.equal(p.TranscodingProfiles.length, 1);
  assert.deepEqual([p.TranscodingProfiles[0].Protocol, p.TranscodingProfiles[0].MaxAudioChannels, p.Evil, p.TranscodingProfiles[0].Extra, p.MaxStreamingBitrate], ["hls", "2", undefined, undefined, 5]);
  assert.deepEqual([p.CodecProfiles[0].Conditions.length, p.SubtitleProfiles.length], [1, 1]);
  for (const bad of [null, {}, [], { TranscodingProfiles: [{ Container: "ts", VideoCodec: "h264 -vf x=y", AudioCodec: "aac" }] }]) assert.equal(readProfile(bad, 5), null);
});

test("the lists of pieces lose every address of the server, and only real pieces are found", () => {
  const master = readMaster(MASTER), list = readPieces(MAIN);
  assert.ok(!/SECRET/.test(JSON.stringify([master, list])));
  const told = writePieces(list);
  assert.ok(!/\?|hls1|SECRET/.test(told) && told.includes('URI="seg/init.mp4"') && told.includes("seg/2.mp4") && told.endsWith("#EXT-X-ENDLIST\n"));
  assert.match(pieceAt(ITEM, list, "seg/1.mp4"), /^\/videos\/1{32}\/hls1\/main\/1\.mp4\?DeviceId=d&MediaSourceId=m&VideoCodec=h264&runtimeTicks=3&actualSegmentLengthTicks=3$/);
  assert.match(pieceAt(ITEM, list, "seg/init.mp4"), /main\/-1\.mp4/);
  for (const bad of ["seg/3.mp4", "seg/1.ts", "file", "seg/-1.mp4"]) assert.equal(pieceAt(ITEM, list, bad), null);
  for (const bad of ["", "<html>", MAIN.replace("hls1/main/1.", "http://x/1."), MAIN.replace("main/2.", "main/9.")]) assert.equal(readPieces(bad), null);
  for (const bad of ["../x", "file?x", "seg/1.mp4/..", "sub/1.ass", "seg/x.ts", ""]) assert.ok(!PIECE.test(bad), bad);
});

test("a list told by another Kino can only name pieces of its film", () => {
  const told = writePieces(readPieces(MAIN)), master = writeMaster(readMaster(MASTER).info);
  assert.deepEqual([readTold("main.m3u8", told), readTold("master.m3u8", master)], [told, master]);
  for (const bad of ["", "<html>", told.replace("seg/1.mp4", "http://192.168.1.1/x"), told.replace("seg/1.mp4", "../server/x"), told.replace("seg/init.mp4", "//evil/x"), told.replace("seg/2.mp4", "seg/9.mp4")]) assert.equal(readTold("main.m3u8", bad), null);
  assert.ok(!/evil/.test(readTold("main.m3u8", told.replace("#EXTINF", `#EXT-X-KEY:METHOD=AES-128,URI="http://evil/k"\n#EXTINF`))));
  for (const bad of [master.replace("main.m3u8", "http://evil/x"), master.replace("#EXT-X-STREAM", `#EXT-X-MEDIA:URI="http://evil"\n#EXT-X-STREAM`)]) assert.equal(readTold("master.m3u8", bad), null);
});

test("a file is read in short parts only, of the size nginx asks for", () => {
  assert.match(readFileSync(new URL("../../installation/web.conf", import.meta.url), "utf8"), new RegExp(`slice ${SLICE / 1_048_576}m;`));
  for (const good of ["bytes=0-0", `bytes=0-${SLICE - 1}`, `bytes=${SLICE}-${2 * SLICE - 1}`]) assert.ok(soundRange(good), good);
  for (const bad of ["", "bytes=0-", "bytes=-5", `bytes=0-${SLICE}`, "bytes=5-1", "bytes=0-1,3-4"]) assert.ok(!soundRange(bad), bad);
});

test("what another Kino says of a film is taken in one shape only", () => {
  const good = { mode: "file", box: "mp4", seconds: 600, width: 1920, audio: [{ index: 1, lang: "FRA", codec: "aac", channels: 2 }, { index: -1 }], subs: [{ index: 3, lang: "<b>", how: "file" }], chapters: [[0, "Début"], ["x", 1]], marks: [["Intro", 5, 60], ["Intro", 60, 5], ["<x>", 1, 2]], url: "http://evil", type: "text/html" };
  const p = readPlay(good);
  assert.deepEqual([p.type, p.url, p.audio.length, p.audio[0].lang, p.subs[0].lang, p.chapters.length, p.marks.length], ["video/mp4", undefined, 1, "fra", "", 1, 1]);
  for (const bad of [null, {}, { mode: "file", box: "html" }, { mode: "file", box: "constructor" }, { mode: "x", box: "mp4" }]) assert.equal(readPlay(bad), null);
  assert.deepEqual([typeOf("file", "video/mp4"), typeOf("main.m3u8"), typeOf("sub/3.vtt"), typeOf("seg/init.mp4")], ["video/mp4", "application/vnd.apple.mpegurl", "text/vtt; charset=utf-8", "video/mp4"]);
  const told = describePlay({ Container: "mkv", RunTimeTicks: 6e9, Path: "/media/x", MediaStreams: [{ Type: "Subtitle", Index: 2, Language: "fra", Codec: "subrip", DeliveryMethod: "External", DeliveryUrl: "/x?ApiKey=SECRET" }] }, null, [], "file");
  assert.ok(!/SECRET|media/.test(JSON.stringify(told)) && told.subs[0].how === "file");
});

test("changing the box or the sound is not converting the picture", () => {
  const of = (why) => remakesPicture({ TranscodingUrl: `/x?a=1&TranscodeReasons=${why}` });
  assert.deepEqual([of("ContainerNotSupported"), of("AudioCodecNotSupported,ContainerNotSupported"), of("VideoCodecNotSupported"), of("ContainerBitrateExceedsLimit"), of("")], [false, false, true, true, true]);
});

test("the limits of a federation are numbers within reason", () => {
  assert.deepEqual(readLend({ most: -1, each: 5, rate: "9", convert: false }), { most: 3, each: 5, rate: 20, convert: false });
  assert.equal(readLend({ most: 0 }).most, 0);
});

// ---------- Lending ----------

function lending(source = {}) {
  const clock = { t: 1_000_000 }, stopped = [], state = { lent: true, holds: true, lists: 0 };
  const group = { id: "fed", libraries: [FILMS], lend: { most: 2, each: 1, rate: 20, convert: true } };
  const file = { Id: ITEM, Container: "mp4", SupportsDirectPlay: true, RunTimeTicks: 6e9, MediaStreams: [{ Type: "Subtitle", Index: 3, DeliveryMethod: "External" }] };
  const shared = {
    toPlay: async (t) => (t === ITEM && state.holds ? { id: ITEM, name: "Dune" } : null), holds: async () => state.holds,
    prepare: async () => ({ source: { ...file, ...source }, session: "s", item: null, segments: [] }),
    playlist: async (p) => { state.lists += 1; return p.includes("master") ? MASTER : MAIN; }, stopConversion: async (d) => { stopped.push(d); },
  };
  const lender = createLender({ shared, lends: (kino) => (state.lent && kino !== "blocked" ? group : null), now: () => clock.t });
  const play = async (kino = "anna", more = {}) => { const [status, data] = await lender.play(kino, group, { title: ITEM, screen: SCREEN, ...more }); return { status, ticket: data?.ticket, data }; };
  const part = (ticket) => lender.check(ticket, "part", "bytes=0-99").then((r) => r.status);
  return { clock, stopped, state, group, lender, play, part };
}
const HLS = { SupportsDirectPlay: false, SupportsTranscoding: true, TranscodingUrl: `/videos/${ITEM}/master.m3u8?${query}&TranscodeReasons=VideoCodecNotSupported` };

test("a ticket opens the pieces of its own film, and nothing else", async () => {
  const w = lending(), { status, ticket, data } = await w.play();
  assert.deepEqual([status, data.mode], [200, "file"]);
  const got = await w.lender.check(ticket, "part", "bytes=0-99");
  assert.deepEqual([got.status, got.target, got.rate], [200, `/Videos/${ITEM}/stream.mp4?Static=true&mediaSourceId=${ITEM}`, 3_750_000]);
  assert.match((await w.lender.check(ticket, "sub/3.vtt", "")).target, /\/Subtitles\/3\/0\/Stream\.vtt$/);
  for (const [t, piece, range] of [[ticket, "part", ""], [ticket, "part", "bytes=0-"], [ticket, "sub/4.vtt", ""], [ticket, "seg/0.ts", ""], ["nope", "file", "bytes=0-9"], ["", "file", "bytes=0-9"]]) assert.equal((await w.lender.check(t, piece, range)).status, 403, `${piece} ${range}`);
  assert.equal((await w.lender.still("basile", ticket))[0], 403, "a ticket belongs to one Kino");
  assert.equal((await w.play("basile", { title: "2".repeat(32) })).status, 403);
  assert.equal((await w.play("basile", { screen: {} })).status, 400);
});

test("cutting stops a film at its next piece", async () => {
  const w = lending(), { ticket } = await w.play();
  assert.equal(await w.part(ticket), 200);
  w.state.lent = false;
  assert.equal(await w.part(ticket), 403);
  w.state.lent = true;
  assert.equal(await w.part(ticket), 403, "the old ticket does not come back");
  const other = (await w.play()).ticket;
  w.state.holds = false; w.group.libraries = ["b".repeat(32)];
  assert.equal(await w.part(other), 403, "taken out of the shared libraries");
});

test("places: so many films at once, given back after a silence or a stop", async () => {
  const w = lending(), one = await w.play();
  assert.equal((await w.play()).status, 409, "one for each Kino");
  assert.equal((await w.play("anna", { instead: one.ticket })).status, 200, "another quality takes the same place");
  const b = await w.play("basile");
  assert.deepEqual([b.status, (await w.play("chloe")).status], [200, 409], "two in all");
  w.lender.stop("anna", b.ticket);
  assert.equal((await w.play("chloe")).status, 409, "nobody gives back the place of another");
  w.lender.stop("basile", b.ticket);
  const c = await w.play("chloe");
  assert.equal(c.status, 200);
  w.clock.t += 4 * 60_000;
  assert.equal((await w.play("basile")).status, 200, "silent for too long");
  assert.equal((await w.lender.still("chloe", c.ticket))[0], 200, "still room: a long pause goes on");
  assert.equal(w.lender.playing("fed").length, 2);
});

test("a converted film: lists in our words, read once, and the conversion is stopped", async () => {
  const w = lending(HLS), { ticket, data } = await w.play();
  assert.equal(data.mode, "hls");
  const [main] = await Promise.all([w.lender.playlist(ticket, "main.m3u8"), w.lender.playlist(ticket, "master.m3u8")]);
  assert.ok(main.status === 200 && !/SECRET/.test(main.body));
  assert.equal(w.state.lists, 2);
  assert.match((await w.lender.check(ticket, "seg/2.mp4", "")).target, /hls1\/main\/2\.mp4/);
  w.lender.stop("anna", ticket);
  assert.equal(w.stopped.length, 1);
  w.group.lend = { ...w.group.lend, convert: false };
  assert.equal((await w.play()).status, 406);
});

test("our server is asked as Jellyfin wants it, and another version outside the libraries is refused", async () => {
  const calls = [];
  const shared = (where) => createShared({ kinoUrl: "http://kino", apiKey: () => "key", get: async (url, o = {}) => {
    calls.push([o.method || "GET", url, o]);
    if (url.includes("/Users")) return Response.json([{ Id: "u1", Policy: {} }, { Id: "u2", Policy: { IsAdministrator: true } }]);
    if (url.includes("VirtualFolders")) return Response.json([{ ItemId: FILMS, Name: "Films", CollectionType: "movies", Locations: ["/media/Films"] }]);
    if (url.includes("PlaybackInfo")) return Response.json({ PlaySessionId: "s", MediaSources: [{ Id: ITEM, Path: where }] });
    return Response.json({ Items: [] });
  } });
  const ask = { device: "d1", profile: {}, rate: 9, at: 2 };
  assert.equal((await shared("/media/Films/x.mkv").prepare(ITEM, [FILMS], ask)).session, "s");
  const sent = calls.find(([, url]) => url.includes("PlaybackInfo"));
  assert.ok(sent[0] === "POST" && sent[1].endsWith("userId=u2") && /DeviceId="d1"/.test(sent[2].headers.Authorization) && JSON.parse(sent[2].body).StartTimeTicks === 20_000_000);
  assert.equal(await shared("/media/Prive/x.mkv").prepare(ITEM, [FILMS], ask), null);
  assert.equal(await shared("/x").playlist("/Users?x=1", "d1"), "");
});

// ---------- Watching, and where each person is ----------

const marksFile = () => createMarks(path.join(mkdtempSync(path.join(tmpdir(), "kino-")), "watch.db"));
const SERIE = { id: "s1", kind: "serie", seasons: [[1, [[1, "a", 50], [2, "b", 50]]], [2, [[1, "c", 50]]]] };

function watching(t, answer = () => ({ status: 200, data: { ticket: "t".repeat(43), mode: "file", box: "mp4", seconds: 100, audio: [], subs: [] } })) {
  const clock = { t: 1_000_000 }, sent = [], marks = marksFile();
  t.after(() => marks.close());
  const rows = [{ n: 1, kino: "k", fed: "f", work: "film:1", body: { id: "f1", kind: "film", seasons: [] } }, { n: 2, kino: "k", fed: "f", work: "serie:1", body: SERIE }];
  const catalog = { find: (kino, id) => rows.find((r) => r.kino === kino && r.body.id === id), suits: (work, limits) => limits.age !== "child", owned: () => false, copies: (w) => rows.filter((r) => r.work === w) };
  const box = { open: true };
  const hub = { ask: async (link, kind, data) => { sent.push([kind, data]); return answer(kind, data); }, opened: () => box.open, addressOf: () => "https://sam.org" };
  const lists = { told: "", asked: [] };
  const fetchList = async (...a) => { lists.asked.push(a); return lists.told; };
  const watch = createWatch({ hub, catalog, marks, fetchList, placeOf: async () => ({ url: "https://8.8.8.8:443", host: "sam.org" }), now: () => clock.t });
  return { clock, sent, marks, watch, box, lists };
}
const sam = { id: "sam", limits: {} }, alex = { id: "alex", limits: {} };

test("the page gets an address of ours; only nginx learns the other Kino's", async (t) => {
  const { watch, box, clock, sent } = watching(t);
  const p = await watch.play(sam, { kino: "k", id: "f1", screen: SCREEN });
  assert.ok(!/sam\.org|8\.8|tttt/.test(JSON.stringify(p)) && p.url === `/federation-play/${p.play}/file`);
  assert.deepEqual(await watch.check(p.play, "file"), { status: 200, url: "https://8.8.8.8:443", host: "sam.org", ticket: "t".repeat(43), type: "video/mp4" });
  for (const [id, piece] of [["x", "file"], [p.play, "../v1"]]) assert.equal((await watch.check(id, piece)).status, 403);
  box.open = false;
  assert.equal((await watch.check(p.play, "file")).status, 403, "closed to this account meanwhile");
  box.open = true;
  assert.deepEqual(await watch.beat(alex, { play: p.play, at: 50 }), { gone: true }, "a play belongs to one person");
  await watch.beat(sam, { play: p.play, at: 50, over: true });
  assert.equal(sent.at(-1)[0], "stop");
  clock.t += 60_000;
  assert.equal((await watch.check(p.play, "file")).status, 403);
});

test("what cannot be played is said plainly, and limits of the account hold", async (t) => {
  const code = (w, who, more) => w.watch.play(who, { kino: "k", id: "f1", screen: SCREEN, ...more }).then(() => 200, (e) => e.status);
  const no = (status) => watching(t, () => status && { status, data: null });
  assert.deepEqual([await code(no(0), sam), await code(no(409), sam), await code(no(406), sam), await code(no(403), sam)], [502, 409, 406, 404]);
  const w = watching(t);
  assert.equal(await code(w, { id: "x", limits: { age: "child" } }), 404);
  assert.equal(await code(w, sam, { id: "s1", episode: [9, 9] }), 404);
  assert.equal(await code(w, sam, { screen: { x: "y".repeat(40_000) } }), 400);
  assert.equal(w.sent.length, 0, "nothing was asked of the other Kino");
});

test("a cut is learnt at once after a failure or a word from the other Kino", async (t) => {
  let cut = false;
  const w = watching(t, (kind) => (kind === "still" ? { status: cut ? 403 : 200 } : { status: 200, data: { ticket: "t".repeat(43), mode: "file", box: "mp4", seconds: 100 } }));
  const p = await w.watch.play(sam, { kino: "k", id: "f1", screen: SCREEN });
  cut = true;
  w.clock.t += 5_000;
  assert.deepEqual(await w.watch.beat(sam, { play: p.play, at: 9 }), { gone: false });
  assert.deepEqual(await w.watch.beat(sam, { play: p.play, failed: true }), { gone: true });
  const q = await w.watch.play(sam, { kino: "k", id: "f1", screen: SCREEN });
  await w.watch.fresh("k");
  assert.equal((await w.watch.check(q.play, "file")).status, 403);
});

test("each person goes on where they were, and the next episode follows", async (t) => {
  const w = watching(t), at = (who) => w.watch.started(who).map(({ place: p }) => [p.s, p.e, p.at]);
  const p = await w.watch.play(sam, { kino: "k", id: "f1", screen: SCREEN });
  await w.watch.beat(sam, { play: p.play, at: 2 });
  assert.deepEqual(at(sam), [], "two seconds are not a start");
  await w.watch.beat(sam, { play: p.play, at: 40 });
  assert.deepEqual([at(sam), at(alex)], [[[0, 0, 40]], []]);
  await w.watch.beat(sam, { play: p.play, at: 95 });
  assert.deepEqual(at(sam), [], "seen to the end");
  w.watch.setSeen(sam, { kino: "k", id: "s1", list: [[1, 1], [1, 2], [7, 7]], on: true });
  assert.deepEqual(at(sam), [[2, 1, 0]]);
  w.watch.setSeen(sam, { kino: "k", id: "s1", list: [[1, 1], [1, 2]], on: false });
  assert.deepEqual(at(sam), []);
});

test("a title that arrives in our library takes each person's place with it, once", async (t) => {
  const marks = marksFile(), done = [];
  t.after(() => marks.close());
  marks.note("sam", "film:1", [0, 0], 40, 100, 1);
  marks.note("sam", "serie:1", [1, 2], 99, 100, 2);
  let up = false;
  const shared = { episodesOf: async () => (up ? [{ Id: "e2", ParentIndexNumber: 1, IndexNumber: 2 }] : null), handOver: async (...a) => { if (up) done.push(a); return up; } };
  const run = () => settleMarks({ marks, ours: (w) => ({ "film:1": "f", "serie:1": "s" })[w], shared });
  await run();
  assert.equal(marks.works().length, 2, "kept while our server is silent");
  up = true;
  await run(); await run();
  assert.deepEqual(done, [["sam", "f", { at: 40, done: false }], ["sam", "e2", { at: 0, done: true }]]);
  assert.equal(marks.works().length, 0);
});

test("nginx is only ever sent to an address of the Internet", async () => {
  const look = (...list) => (name, o, done) => done(null, list.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })));
  assert.deepEqual(await placeOf("https://sam.org:8443", false, look("192.168.1.1", "8.8.8.8")), { url: "https://8.8.8.8:8443", host: "sam.org:8443" });
  assert.equal((await placeOf("https://sam.org", false, look("2a01:e0a::1"))).url, "https://[2a01:e0a::1]:443");
  for (const bad of [look("127.0.0.1"), look("172.18.0.2", "fd00::1"), (n, o, d) => d(new Error("x"))]) assert.equal(await placeOf("https://sam.org", false, bad), null);
});

test("the page gets the lists from our own Kino, and nobody fills it alone", async (t) => {
  const w = watching(t), p = await w.watch.play(sam, { kino: "k", id: "f1", screen: SCREEN });
  w.lists.told = "#EXTM3U\n#EXTINF:3,\nhttp://192.168.1.1/\n";
  assert.equal((await w.watch.playlist(p.play, "main.m3u8")).status, 404);
  w.lists.told = "#EXTM3U\n#EXTINF:3,\nseg/0.ts\n#EXT-X-ENDLIST\n";
  assert.match((await w.watch.playlist(p.play, "main.m3u8")).body, /seg\/0\.ts/);
  assert.deepEqual(w.lists.asked[0], ["https://sam.org", "main.m3u8", "t".repeat(43)]);
  for (const [id, piece] of [["x", "main.m3u8"], [p.play, "file"]]) assert.equal((await w.watch.playlist(id, piece)).status, 403);
  for (let i = 0; i < 10; i++) await w.watch.play(sam, { kino: "k", id: "f1", screen: SCREEN });
  w.clock.t += 60_000;
  assert.equal((await w.watch.check(p.play, "file")).status, 403, "the oldest one is over");
});

test("a page closed without a word gives its place back to the same film", async (t) => {
  const w = watching(t), stops = () => w.sent.filter(([kind]) => kind === "stop").length;
  const go = (who, more) => w.watch.play(who, { kino: "k", id: "f1", screen: SCREEN, ...more });
  await go(sam); await go(sam);
  assert.equal(stops(), 0, "two screens at once are two plays");
  w.clock.t += 50_000;
  await go(alex); await go(sam, { id: "s1", episode: [1, 1] });
  assert.equal(stops(), 0, "neither another person nor another title");
  await go(sam);
  assert.equal(stops(), 2);
});

test("a list is fetched with its ticket, and only whole", async (t) => {
  const server = createServer((req, res) => { res.statusCode = req.headers["x-kino-ticket"] === "good" ? 200 : 404; res.end(req.url); });
  await new Promise((done) => { server.listen(0, "127.0.0.1", done); });
  t.after(() => server.close());
  const at = `http://127.0.0.1:${server.address().port}`;
  assert.equal(await fetchList(at, "main.m3u8", "good", { local: true }), "/federation/play/main.m3u8");
  assert.equal(await fetchList(at, "main.m3u8", "bad", { local: true }), null);
  assert.equal(await fetchList(at.replace("127.0.0.1", "localhost"), "main.m3u8", "good"), null, "never an address of the home");
});
