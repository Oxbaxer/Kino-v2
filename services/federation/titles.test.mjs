// Titles, the local catalogue and what each account sees of it: node --test services/federation
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createCatalog, MOST } from "./catalog.mjs";
import { createExchange } from "./exchange.mjs";
import { createHub, newState } from "./hub.mjs";
import { createReaders, limitsOf } from "./readers.mjs";
import { ageOf, describe, readTitle, text, workOf } from "./titles.mjs";
import { newMessage } from "./wire.mjs";
import { open } from "./identity.mjs";

const id = (n) => n.toString(16).padStart(32, "0");
const A = "a".repeat(32), B = "b".repeat(32), NOW = 1_800_000_000_000;
const film = (n, more = {}) => readTitle({ id: id(n), kind: "film", title: `Film ${n}`, year: 2000 + n % 20, mins: 100, added: n, genres: ["Drame"], cert: "FR-12", tmdb: String(1000 + n), ...more }, NOW);
const held = (lib, ...list) => list.map((title) => ({ lib, title }));
/** Everything a member gets, as it would keep it. */
function visit(from, to, libs, kino = "sam", fed = "f") {
  for (let i = 0; i < 100; i += 1) {
    const p = to.placeOf(kino, fed);
    const more = to.keepPage(kino, fed, JSON.parse(JSON.stringify(from.page(libs, p?.token || "", p?.seq || 0))), NOW);
    if (!more) return more;
  }
  throw new Error("it never ends");
}
const names = (c, filters) => c.search(filters).map((n) => c.row(n).body.title);

test("a title from another Kino is accepted in one shape only", () => {
  assert.equal(readTitle(null), null);
  assert.equal(readTitle({ id: "../x", kind: "film", title: "x" }), null);
  assert.equal(readTitle({ id: id(1), kind: "virus", title: "x" }), null);
  assert.equal(readTitle({ id: id(1), kind: "film", title: " \u202e\u0000 " }), null);
  const t = readTitle({ id: id(1), kind: "serie", title: "A\u202eB\n C", year: "2000", line: "x".repeat(9_000), genres: ["a", {}, "a", ...Array(50).fill("z")], poster: "../../etc", back: "ok-1", imdb: "tt12 OR 1", tmdb: "7", colour: "red", path: "/secret", added: 9e15, audio: ["fra", "<b>"], seasons: [[1, [[1, "Un", 40], "x", [2, 5, -1]]], "x", [-1, [[1, "a", 1]]]] }, NOW);
  assert.equal(t.title, "A B C");
  assert.equal(t.line.length, 1_500);
  assert.deepEqual([t.year, t.genres, t.poster, t.back, t.imdb, t.tmdb, t.colour, t.path, t.audio], [0, ["a", "z"], "", "ok-1", "", "7", "", undefined, ["fra"]]);
  assert.ok(t.added <= NOW + 86_400_000, "a date of the far future does not stay at the top for ever");
  assert.deepEqual(t.seasons, [[1, [[1, "Un", 40], [2, "", 0]]]]);
  assert.equal(readTitle({ id: id(1), kind: "serie", title: "x", seasons: Array.from({ length: 200 }, (_, s) => [s, Array(100).fill([1, "", 1])]) }).seasons.reduce((n, [, e]) => n + e.length, 0), 3_000);
  assert.equal(text("👨‍👩‍👧 é".repeat(3), 400).length > 0, true);
});

test("the longest title still fits in a message", () => {
  const t = readTitle({ id: id(1), kind: "serie", title: "x", line: "語".repeat(5_000), seasons: [[1, Array.from({ length: 5_000 }, (_, i) => [i, "語".repeat(300), 24])]] });
  assert.equal(t.seasons[0][1].length, 3_000);
  assert.ok(Buffer.byteLength(JSON.stringify(t)) < 300_000);
});

test("what our server says becomes a title, without where the file is", () => {
  const t = describe({
    Id: id(5), Type: "Series", Name: "Dark", Path: "/media/Series/Dark", OfficialRating: "DE-16", Genres: ["Drame"], DateCreated: "2026-01-02T00:00:00Z", ProviderIds: { Tmdb: "70523", Imdb: "tt5753856" },
    People: [{ Type: "Actor", Name: "Louis" }, { Type: "Director", Name: "Baran" }], ImageTags: { Primary: "abc" }, ImageBlurHashes: { Primary: { abc: "LEHV6nWB2yk8pyo0adR*.7kCMdnj" } }, UserData: { Played: true },
  }, [{ ParentIndexNumber: 0, IndexNumber: 1, Name: "Bonus" }, { ParentIndexNumber: 1, IndexNumber: 2, Name: "Deux", RunTimeTicks: 30e9 }, { ParentIndexNumber: 1, IndexNumber: 1, Name: "Un", Path: "/media/x" }]);
  assert.deepEqual(t.seasons, [[1, [[1, "Un", 0], [2, "Deux", 50]]], [0, [[1, "Bonus", 0]]]]);
  assert.match(t.colour, /^#[0-9a-f]{6}$/);
  assert.deepEqual([t.by, t.cast, t.poster, t.back, t.tmdb], ["Baran", ["Louis"], "abc", "", "70523"]);
  assert.doesNotMatch(JSON.stringify(t), /media|Played/);
  assert.equal(workOf(t, "k"), "serie:t70523");
  assert.equal(workOf({ ...t, tmdb: "", imdb: "" }, "k"), `k:${id(5)}`);
});

test("ages are read in the marks of several countries; an unknown one stays unknown", () => {
  const marks = { "FR-12": 12, "FR-U": 0, "Tous publics": 0, "PG-13": 13, PG: 10, "TV-MA": 17, "TV-Y7": 7, R: 17, "US-R": 17, "CA-R": 18, "GB-15": 15, "GB-12A": 12, "DE-16": 16, "FSK 16": 16, "MA 15+": 15, 18: 18, "BR-L": 0, NR: null, "": null, "Interdit": null, A: null, 1984: null, constructor: null };
  for (const [mark, age] of Object.entries(marks)) assert.equal(ageOf(mark), age, mark);
});

test("only the changes travel, and only of what is lent", () => {
  const sam = createCatalog(":memory:"), me = createCatalog(":memory:");
  sam.hold([...held(A, film(1), film(2)), ...held(B, film(3))]);
  visit(sam, me, [A]);
  assert.deepEqual(names(me, { sort: "title" }), ["Film 1", "Film 2"]);
  const token = me.placeOf("sam", "f").token;
  assert.deepEqual(sam.page([A], token, me.placeOf("sam", "f").seq).titles, [], "nothing new, nothing sent");
  // 1 changes, 2 moves to a library that is not lent, 3 goes, 4 comes.
  assert.equal(sam.hold([...held(A, film(1, { title: "Film un" }), film(4)), ...held(B, film(2))]), 4);
  const next = sam.page([A], token, me.placeOf("sam", "f").seq);
  assert.deepEqual([next.titles.map((t) => t.title), next.gone], [["Film un", "Film 4"], [id(2)]], "never the number of a title that was not lent");
  visit(sam, me, [A]);
  assert.deepEqual(names(me, { sort: "title" }), ["Film 4", "Film un"]);
  // Another choice of libraries: everything is told again, and what is no longer lent disappears.
  visit(sam, me, [B]);
  assert.deepEqual(names(me), ["Film 2"]);
  assert.equal(sam.page([B], "made up", 9).from, 0);
});

test("a big library comes in pages, and stays whole while it is told again", () => {
  const sam = createCatalog(":memory:"), me = createCatalog(":memory:");
  sam.hold(held(A, ...Array.from({ length: 450 }, (_, i) => film(i + 1, { line: "x".repeat(900) }))));
  const first = sam.page([A], "", 0);
  assert.ok(first.more && first.titles.length <= 200 && JSON.stringify(first).length < 400_000);
  visit(sam, me, [A]);
  assert.equal(me.search().length, 450);
  const p = sam.page([A, B], "", 0);
  me.keepPage("sam", "f", p, NOW);
  assert.equal(me.search().length, 450, "the titles not told again yet are still there");
  visit(sam, me, [A, B]);
  assert.equal(me.search().length, 450);
});

test("an answer that makes no sense changes nothing", () => {
  const sam = createCatalog(":memory:"), me = createCatalog(":memory:");
  sam.hold(held(A, film(1)));
  visit(sam, me, [A]);
  const good = sam.page([A], "", 0);
  for (const bad of [null, {}, { ...good, token: "" }, { ...good, to: -1 }, { ...good, titles: "x" }, { ...good, from: 5 }, { ...good, from: 0, to: 0, more: true }, { ...good, titles: Array(1_001).fill({}) }]) assert.equal(me.keepPage("sam", "f", bad, NOW), null);
  assert.equal(me.search().length, 1);
  me.keepPage("sam", "f", { ...good, titles: [{ id: "x" }, null, 5] }, NOW);
  assert.equal(me.search().length, 0);
  assert.ok(MOST <= 20_000);
});

test("one work is shown once, never when we have it, and each choice finds its own", () => {
  const me = createCatalog(":memory:"), sam = createCatalog(":memory:"), alex = createCatalog(":memory:");
  sam.hold(held(A, film(1, { title: "Le Voyage de Chihiro", mins: 125, genres: ["Animation", "Familial"], by: "Hayao Miyazaki", added: 50 }), film(2, { title: "Éden", mins: 90 }), film(3, { title: "Dune", width: 3840, range: "hdr" })));
  alex.hold(held(A, film(9, { title: "Spirited Away", tmdb: "1001", mins: 125, added: 60 }), film(4, { kind: "serie", title: "Dark", tmdb: "1002", seasons: [[1, [[1, "x", 50]]]] })));
  visit(sam, me, [A], "sam"); visit(alex, me, [A], "alex");
  me.hold(held(A, film(77, { tmdb: "1003" })));   // Dune is at home
  assert.equal(me.search().length, 3);
  assert.equal(me.copies("film:t1001").length, 2);
  assert.deepEqual(names(me, { kind: "serie" }), ["Dark"]);
  assert.deepEqual(names(me, { q: "MIYAZ chih" }), ["Le Voyage de Chihiro"]);
  assert.deepEqual(names(me, { q: "eden" }), ["Éden"]);
  assert.deepEqual(names(me, { q: '" OR * -- é' }), [], "what is typed is only ever words");
  assert.deepEqual(names(me, { genre: "animation" }), ["Le Voyage de Chihiro"]);
  assert.deepEqual(names(me, { show: "short", kind: "film" }), ["Éden"]);
  me.hold([]);
  assert.deepEqual(names(me, { show: "hdr" }), ["Dune"], "no longer at home: shown at the others'");
  me.only([{ kino: "alex", fed: "f" }]);
  assert.equal(me.search().length, 2);
});

test("the limits of an account apply to the others' titles, and unknown means no", () => {
  const me = createCatalog(":memory:"), sam = createCatalog(":memory:"), alex = createCatalog(":memory:");
  sam.hold(held(A, film(1, { cert: "FR-U" }), film(2, { cert: "FR-12" }), film(3, { cert: "FR-16" }), film(4, { cert: "" }), film(5, { cert: "FR-U" })));
  alex.hold(held(A, film(6, { cert: "PG-13", tmdb: "1005" })));
  visit(sam, me, [A], "sam"); visit(alex, me, [A], "alex");
  const seen = (policy) => names(me, { sort: "title", ...limitsOf(policy) });
  assert.equal(seen({}).length, 5);
  assert.deepEqual(seen({ MaxParentalRating: 12 }), ["Film 1", "Film 2"], "one copy marked for older people hides the work");
  assert.deepEqual(seen({ MaxParentalRating: 0 }), ["Film 1"]);
  assert.equal(seen({ BlockUnratedItems: ["Movie"] }).length, 4);
  assert.ok(!me.suits("film:t1005", { age: 12 }) && me.suits("film:t1005", { age: 13 }) && !me.suits("film:t1004", { age: 18 }) && !me.suits("nothing"));
  for (const policy of [null, { IsDisabled: true }, { BlockedTags: ["x"] }, { AllowedTags: ["x"] }]) assert.equal(limitsOf(policy), null);
});

// ---------- Two whole Kinos ----------

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(50)]);
async function two(t) {
  const clock = { t: NOW }, now = () => clock.t, kinos = {}, sent = [];
  const dir = await mkdtemp(path.join(tmpdir(), "kino-fed-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const name of ["anna", "basile"]) {
    const k = kinos[name] = { address: `https://${name}.example.org`, all: [], off: false, stamps: 0 };
    k.catalog = createCatalog(":memory:");
    k.shared = {
      libraries: async () => [{ id: A, name: "Films" }], people: async () => [], stamp: async () => ({ text: JSON.stringify(k.all), late: false }), scan: async () => { k.stamps += 1; return k.all; },
      holds: async (title, libs) => k.all.some((x) => x.title.id === title && libs.includes(x.lib)), picture: async () => k.sends ?? JPEG,
    };
    const state = newState();
    k.id = state.identity.id;
    k.hub = createHub({
      state, save: async () => {}, shared: k.shared, catalog: k.catalog, address: k.address, now, onFresh: (...a) => { k.fresh = a; },
      send: async (who, to, kind, data) => {
        const there = Object.values(kinos).find((x) => x.address === to.address);
        sent.push(kind);
        if (!there || there.off) return null;
        const { sealed } = newMessage(who, to.id, kind, data, now());
        const { body } = await there.hub.receive(sealed), a = body && open(to.id, "answer", body);
        return a ? { status: a.status, data: a.data } : null;
      },
    });
    k.exchange = createExchange({ hub: k.hub, catalog: k.catalog, shared: k.shared, dir: path.join(dir, name), now, room: 120 });
    await k.hub.rename(name);
  }
  const { anna, basile } = kinos;
  basile.all = [...held(A, film(1, { poster: "p1" }), film(2, { poster: "p2", cert: "FR-16" })), ...held(B, film(3))];
  const fed = await anna.hub.create("La famille", [A]);
  await anna.hub.invite(fed, true);
  await basile.hub.join((await anna.hub.view()).groups[0].invites[0].link, [A]);
  await anna.exchange.syncAll();
  assert.equal(anna.catalog.placeOf(basile.id, fed), null, "not read yet: « nothing » would be wrong");
  basile.exchange.follow(); await basile.exchange.scan(); await anna.exchange.scan(); await anna.exchange.retry();
  return { clock, anna, basile, fed, sent, dir };
}

test("two Kinos: the titles come, follow every cut at once, and survive a silence", async (t) => {
  const { anna, basile, fed, sent } = await two(t);
  const seen = () => names(anna.catalog, { sort: "title" });
  assert.deepEqual(seen(), ["Film 1", "Film 2"]);
  assert.equal((await anna.hub.view()).groups[0].members.find((m) => !m.me).titles, 2);
  // Nothing changed: the library is not read again.
  await basile.exchange.scan();
  assert.equal(basile.stamps, 1);
  basile.all = [...basile.all, ...held(A, film(4))];
  await basile.exchange.scan(); await anna.exchange.syncAll();
  assert.deepEqual(anna.fresh, [basile.id, fed], "told that something is new");
  assert.equal(seen().length, 3);
  basile.off = true; await anna.exchange.syncAll();
  assert.equal(seen().length, 3, "a Kino that is off keeps its place");
  basile.off = false; await basile.hub.settle(fed, { paused: true }); await anna.exchange.syncAll();
  assert.equal(seen().length, 0, "cut: nothing is left");
  await basile.hub.settle(fed, { paused: false }); await anna.exchange.syncAll();
  assert.equal(seen().length, 3);
  await anna.hub.block(basile.id, true); anna.exchange.follow();
  assert.equal(seen().length, 0, "a blocked Kino shows nothing");
  sent.length = 0; await anna.exchange.syncAll();
  assert.deepEqual(sent, [], "and is not asked anything");
});

test("pictures are asked together, kept, checked, and refused when not lent", async (t) => {
  const { anna, basile, fed, sent, dir } = await two(t);
  const rows = anna.catalog.search({ sort: "title" }).map((n) => anna.catalog.row(n));
  sent.length = 0;
  const got = await Promise.all(rows.map((r) => anna.exchange.picture(r, "poster")));
  assert.deepEqual([got.map((g) => g.type), sent], [["image/jpeg", "image/jpeg"], ["picture"]]);
  await anna.exchange.picture(rows[0], "poster");
  assert.equal(sent.length, 1, "kept");
  assert.equal(await anna.exchange.picture(rows[0], "back"), null, "there is none");
  await writeFile(path.join(dir, "anna", "old"), Buffer.alloc(90));
  await anna.exchange.tidy();
  assert.ok((await readdir(path.join(dir, "anna"))).length <= 2);
  const ask = (titles) => anna.hub.ask({ kino: basile.id, fed }, "picture", { what: "poster", titles });
  assert.deepEqual(Object.keys((await ask([id(1), id(3), "../x", 5])).data.pictures), [id(1)], "a title that is not lent has no picture");
  basile.sends = Buffer.from("<svg onload=alert(1)>");
  assert.equal(await anna.exchange.picture({ ...rows[1], body: { ...rows[1].body, poster: "p9" } }, "poster"), null, "only a real picture is kept");
});

test("each person sees what the administrator and their account allow", async (t) => {
  const { anna, basile, clock } = await two(t);
  const people = { ["1".repeat(20)]: { Id: "1".repeat(32), Policy: { IsAdministrator: true } }, ["2".repeat(20)]: { Id: "2".repeat(32), Policy: { MaxParentalRating: 12 } } };
  let asked = 0;
  const readers = createReaders({
    kinoUrl: "http://kino", hub: anna.hub, catalog: anna.catalog, picture: anna.exchange.picture, now: () => clock.t,
    get: async (_, { headers }) => { asked += 1; const me = people[/Token="(\w+)"/.exec(headers.Authorization)[1]]; return me ? Response.json(me) : new Response("", { status: 401 }); },
  });
  const go = (who, at, q = "") => readers.route({ headers: { "x-kino-token": who.repeat(20) }, socket: {} }, at.split("/").filter(Boolean), new URLSearchParams(q));
  await assert.rejects(go("3", ""), { status: 401 });
  assert.deepEqual([await go("1", ""), await go("2", "")], [{ on: true }, { on: false }]);
  await assert.rejects(go("2", "titles"), { status: 403 });
  await anna.hub.openTo(["2".repeat(32)]);
  assert.deepEqual((await go("2", "titles")).items.map((i) => i.title), ["Film 1"]);
  await assert.rejects(go("2", `title/${basile.id}/${id(2)}`), { status: 404 });
  const all = await go("1", "titles", "kind=film&sort=title");
  assert.deepEqual([all.total, all.next, all.items[0].names, all.items[0].away], [2, null, ["basile"], false]);
  const page = await go("1", `title/${basile.id}/${id(1)}`);
  assert.deepEqual([page.title, page.copies.length, page.here], ["Film 1", 1, false]);
  await assert.rejects(go("1", `title/${basile.id}/${id(3)}`), { status: 404 });
  const url = new URL(page.poster, "http://x"), [, , , n, what, tag] = url.pathname.split("/");
  assert.equal((await readers.picture(n, what, tag, url.searchParams.get("k"))).type, "image/jpeg");
  for (const k of [null, "", "x".repeat(22)]) await assert.rejects(readers.picture(n, what, tag, k), { status: 404 });
  await assert.rejects(readers.picture(String(Number(n) + 1), what, tag, url.searchParams.get("k")), { status: 404 });
  assert.equal(asked, 3, "an account is asked for once in a while, not at each page");
  clock.t += 3_600_000;
  assert.equal((await go("1", "recent")).items[0].away, true);
  clock.t += 4 * 86_400_000;
  assert.deepEqual((await go("1", "recent")).items, [], "gone from the home page after a few days");
  assert.equal((await go("1", "titles")).items.length, 2);
});

test("a file that is not a catalogue is made again", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "kino-cat-")), file = path.join(dir, "catalog.db");
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(file, "not a database, not at all, not even a little bit".repeat(30));
  const c = createCatalog(file); c.hold(held(A, film(1))); const { secret } = c; c.close();
  const again = createCatalog(file); assert.ok(again.owned("film:t1001") && again.secret === secret); again.close();
});
