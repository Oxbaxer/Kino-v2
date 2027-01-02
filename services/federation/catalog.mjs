// The catalogue, in one local file (SQLite): `mine`, what this Kino holds, with a number that grows at each change so that the others only ask
// for what is new; `theirs`, what the others lend us, so
// that our pages never wait for them, and `works`, one line for each film or series of theirs, however many copies there are. Losing the file only means filling it again.
import { createHash, randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { ageOf, fold, readTitle, workOf } from "./titles.mjs";

const VERSION = "1";
const PAGE = { titles: 200, bytes: 300_000 };   // one answer stays well under the 512 KB of a message
export const MOST = 20_000;                       // titles kept of one Kino in one federation…
export const ROOM = 80_000_000;                   // …and their size: nobody fills our disk
const SORTS = { recent: "added DESC", year: "year DESC, sort", title: "sort", length: "mins, sort" };
const KEPT_LISTS = 40;

const TABLES = `
  CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID;
  CREATE TABLE mine (id TEXT PRIMARY KEY, lib TEXT, was TEXT, seq INT, work TEXT, hash TEXT, body TEXT);
  CREATE INDEX mine_seq ON mine (seq); CREATE INDEX mine_work ON mine (work, lib);
  CREATE TABLE theirs (n INTEGER PRIMARY KEY, kino TEXT, fed TEXT, id TEXT, work TEXT, kind TEXT, sort TEXT, year INT, mins INT, added INT, age INT, hdr INT, genres TEXT, fill INT, size INT, UNIQUE (kino, fed, id));
  CREATE INDEX theirs_work ON theirs (work);
  CREATE TABLE works (work TEXT PRIMARY KEY, n INT, kind TEXT, sort TEXT, year INT, mins INT, added INT, age INT, rated INT, hdr INT, genres TEXT, owned INT);
  CREATE TABLE about (n INTEGER PRIMARY KEY, body TEXT);
  CREATE VIRTUAL TABLE find USING fts5 (words, prefix='2 3');
  CREATE TABLE place (kino TEXT, fed TEXT, token TEXT, seq INT, fill INT, whole INT, at INT, PRIMARY KEY (kino, fed)) WITHOUT ROWID;`;

function openFile(file) {
  const open = () => {
    const db = new DatabaseSync(file);
    try { db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA cache_size=-8000; PRAGMA temp_store=MEMORY"); return db; } catch (err) { db.close(); throw err; }
  };
  const sound = (db) => { try { return db.prepare("SELECT v FROM meta WHERE k = 'version'").get()?.v === VERSION; } catch { return false; } };
  let db = null;
  try { db = open(); } catch { /* not a catalogue any more: made again below */ }
  if (db && sound(db)) return db;
  db?.close();
  if (file !== ":memory:") for (const end of ["", "-wal", "-shm"]) rmSync(file + end, { force: true });
  db = open();
  db.exec(TABLES);
  const set = db.prepare("INSERT INTO meta VALUES (?, ?)");
  set.run("version", VERSION); set.run("epoch", randomBytes(16).toString("hex")); set.run("secret", randomBytes(32).toString("hex"));
  return db;
}

export function createCatalog(file) {
  const db = openFile(file);
  const ready = new Map();
  const sql = (q) => { if (!ready.has(q)) ready.set(q, db.prepare(q)); return ready.get(q); };
  const meta = (k) => sql("SELECT v FROM meta WHERE k = ?").get(k)?.v;
  const epoch = meta("epoch");
  let lists = new Map();   // a choice of filters → every title found, until something changes
  const touched = () => { lists = new Map(); };

  const changed = new Set();   // works to sum up again before the end of the transaction
  function together(work) {
    db.exec("BEGIN");
    try { const made = work(); sumUp(); db.exec("COMMIT"); return made; } catch (err) { db.exec("ROLLBACK"); changed.clear(); touched(); throw err; }
  }

  /** One copy marked for older people, or not marked, is enough to make the work unsuitable: 99. */
  function sumUp() {
    if (!changed.size) return;
    for (const work of changed) {
      sql("DELETE FROM works WHERE work = ?").run(work);
      sql(`INSERT INTO works SELECT work, min(n), kind, min(sort), max(year), min(mins), max(added), max(coalesce(age, 99)), count(age), max(hdr), group_concat(DISTINCT genres),
        EXISTS (SELECT 1 FROM mine m WHERE m.work = theirs.work AND m.lib <> '') FROM theirs WHERE work = ? GROUP BY work`).run(work);
    }
    changed.clear();
    touched();
  }

  // ---------- Ours ----------

  const top = () => sql("SELECT max(seq) AS s FROM mine").get().s || 0;

  /** Everything this Kino holds, [{ lib, title }]: notes what is new, changed, moved or gone. Gives how many did. */
  function hold(all) {
    return together(() => {
      sql("INSERT OR REPLACE INTO meta VALUES ('read', 'yes')").run();
      let seq = top(), changes = 0;
      const known = new Map(sql("SELECT id, lib, was, hash FROM mine").all().map((r) => [r.id, r]));
      const put = sql("INSERT OR REPLACE INTO mine VALUES (?, ?, ?, ?, ?, ?, ?)");
      // The libraries it was in before are remembered: only those it was lent from learn that it left.
      const before = (r, lib) => (r?.lib && r.lib !== lib && !r.was.includes(r.lib) ? `${r.was}${r.lib} ` : r?.was || "");
      for (const { lib, title } of all) {
        const body = JSON.stringify(title), hash = createHash("sha256").update(body).digest("base64url"), old = known.get(title.id);
        known.delete(title.id);
        if (old?.hash === hash && old.lib === lib) continue;
        put.run(title.id, lib, before(old, lib), seq += 1, workOf(title, ""), hash, body); changes += 1;
      }
      for (const r of known.values()) if (r.lib) { put.run(r.id, "", before(r, ""), seq += 1, "", "", ""); changes += 1; }
      if (changes) { sql("UPDATE works SET owned = work IN (SELECT work FROM mine WHERE lib <> '')").run(); touched(); }
      return changes;
    });
  }

  /** What a member is told: the titles of these libraries changed since its last visit. Another choice of libraries starts again from nothing. */
  function page(libraries, token, since) {
    const now = createHash("sha256").update([epoch, ...[...libraries].sort()].join(" ")).digest("base64url").slice(0, 22);
    const from = token === now && Number.isSafeInteger(since) && since > 0 && since <= top() ? since : 0;
    const answer = { token: now, from, to: from, titles: [], gone: [], more: false };
    let bytes = 0;
    for (const r of sql("SELECT seq, id, lib, was, body FROM mine WHERE seq > ? ORDER BY seq").iterate(from)) {
      if (libraries.includes(r.lib)) {
        const size = Buffer.byteLength(r.body);
        if (answer.titles.length && (answer.titles.length >= PAGE.titles || bytes + size > PAGE.bytes)) { answer.more = true; break; }
        bytes += size;
        answer.titles.push(JSON.parse(r.body));
      // Never the number of a title that was not lent to them.
      } else if (from && libraries.some((l) => r.was.includes(l))) {
        if (answer.gone.length >= 5_000) { answer.more = true; break; }
        answer.gone.push(r.id);
      }
      answer.to = r.seq;
    }
    return answer;
  }

  // ---------- Theirs ----------

  const placeOf = (kino, fed) => sql("SELECT * FROM place WHERE kino = ? AND fed = ?").get(kino, fed) || null;

  function remove(rows) {
    for (const { n, work } of rows) { changed.add(work); sql("DELETE FROM theirs WHERE n = ?").run(n); sql("DELETE FROM about WHERE n = ?").run(n); sql("DELETE FROM find WHERE rowid = ?").run(n); }
  }

  function put(kino, fed, fill, t, body) {
    const old = sql("SELECT n, work FROM theirs WHERE kino = ? AND fed = ? AND id = ?").get(kino, fed, t.id);
    if (old) remove([old]);
    const { lastInsertRowid: n } = sql("INSERT INTO theirs (kino, fed, id, work, kind, sort, year, mins, added, age, hdr, genres, fill, size) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(kino, fed, t.id, workOf(t, kino), t.kind, fold(t.title) || t.title, t.year, t.mins, t.added, ageOf(t.cert), t.width >= 3_200 && t.range ? 1 : 0, `|${t.genres.map(fold).join("|")}|`, fill, body.length);
    changed.add(workOf(t, kino));
    sql("INSERT INTO about VALUES (?, ?)").run(n, body);
    sql("INSERT INTO find (rowid, words) VALUES (?, ?)").run(n, fold([t.title, t.original, t.by, t.year || "", ...t.genres, ...t.cast].join(" ")));
  }

  /** One answer of a member, kept. Gives whether there is more to ask, or null when the answer makes no sense. */
  function keepPage(kino, fed, answer, now) {
    const { token, from, to, titles, gone, more } = answer || {};
    const place = placeOf(kino, fed);
    const again = from === 0;
    if (typeof token !== "string" || !/^[\w-]{1,64}$/.test(token) || !Number.isSafeInteger(to) || to < 0 || !Array.isArray(titles) || titles.length > 1_000) return null;
    if (!again && (!place || place.token !== token || from !== place.seq || to < from)) return null;
    if (more === true && to <= from) return null;   // it would never end
    return together(() => {
      // Starting again: what is not told this time disappears at the end, so the pages are never empty meanwhile.
      const fill = again ? (place?.fill || 0) + 1 : place.fill;
      let { count, size } = sql("SELECT count(*) AS count, coalesce(sum(size), 0) AS size FROM theirs WHERE kino = ? AND fed = ? AND fill = ?").get(kino, fed, fill);
      for (const raw of titles) {
        const t = readTitle(raw, now);
        if (!t) continue;
        const body = JSON.stringify(t), known = sql("SELECT fill, size FROM theirs WHERE kino = ? AND fed = ? AND id = ?").get(kino, fed, t.id);
        const told = known?.fill === fill, grows = body.length - (told ? known.size : 0);
        if ((!told && count >= MOST) || size + grows > ROOM) continue;
        size += grows;
        if (!told) count += 1;
        put(kino, fed, fill, t, body);
      }
      for (const id of Array.isArray(gone) ? gone.slice(0, 10_000) : []) if (typeof id === "string") remove(sql("SELECT n, work FROM theirs WHERE kino = ? AND fed = ? AND id = ?").all(kino, fed, id));
      const whole = more === true ? (again ? 0 : place.whole) : 1;
      if (whole) remove(sql("SELECT n, work FROM theirs WHERE kino = ? AND fed = ? AND fill <> ?").all(kino, fed, fill));
      sql("INSERT OR REPLACE INTO place VALUES (?, ?, ?, ?, ?, ?, ?)").run(kino, fed, token, to, fill, whole, now);
      return more === true;
    });
  }

  /** Nothing is lent any more by this Kino in this federation. */
  const forget = (kino, fed) => together(() => {
    remove(sql("SELECT n, work FROM theirs WHERE kino = ? AND fed = ?").all(kino, fed));
    sql("DELETE FROM place WHERE kino = ? AND fed = ?").run(kino, fed);
  });

  /** Only these links are left, [{ kino, fed }]: the titles of the others go. */
  function only(links) {
    const left = new Set(links.map((l) => `${l.kino} ${l.fed}`));
    for (const p of sql("SELECT kino, fed FROM place").all()) if (!left.has(`${p.kino} ${p.fed}`)) forget(p.kino, p.fed);
  }

  // ---------- For our pages ----------

  /** Every title found, each work once, as numbers of `theirs`. What we have at home is left out. `age`: the most a viewer may see. */
  function search({ kind = "", genre = "", show = "", sort = "recent", q = "", age = null, unrated = true } = {}) {
    const words = fold(q).split(" ").filter(Boolean).slice(0, 8);
    const key = JSON.stringify([kind, fold(genre), show, sort, words, age, unrated]);
    if (lists.has(key)) return lists.get(key);
    const where = ["owned = 0"], args = [];
    if (kind) { where.push("kind = ?"); args.push(kind); }
    if (genre) { where.push("instr(genres, ?) > 0"); args.push(`|${fold(genre)}|`); }
    if (show === "short") where.push("mins BETWEEN 1 AND 119");
    if (show === "hdr") where.push("hdr = 1");
    if (words.length) { where.push("work IN (SELECT work FROM theirs WHERE n IN (SELECT rowid FROM find WHERE find MATCH ?))"); args.push(words.map((w) => `"${w}"*`).join(" ")); }
    if (age !== null) { where.push("age <= ?"); args.push(age); } else if (!unrated) where.push("rated > 0");
    const found = sql(`SELECT n FROM works WHERE ${where.join(" AND ")} ORDER BY ${SORTS[sort] || SORTS.recent}`).all(...args).map((r) => r.n);
    if (lists.size >= KEPT_LISTS) lists.delete(lists.keys().next().value);
    lists.set(key, found);
    return found;
  }

  function row(n) {
    const r = sql("SELECT t.*, a.body FROM theirs t JOIN about a ON a.n = t.n WHERE t.n = ?").get(n);
    return r ? { ...r, body: JSON.parse(r.body) } : null;
  }
  const copies = (work) => sql("SELECT min(n) AS n FROM theirs WHERE work = ? GROUP BY kino ORDER BY n").all(work).map((r) => row(r.n));
  const find = (kino, id) => { const r = sql("SELECT min(n) AS n FROM theirs WHERE kino = ? AND id = ?").get(kino, id); return r?.n ? row(r.n) : null; };
  const owned = (work) => Boolean(sql("SELECT 1 FROM mine WHERE work = ? AND lib <> ''").get(work));
  /** Our own copy of a work, or "". */
  const ours = (work) => sql("SELECT id FROM mine WHERE work = ? AND lib <> ''").get(work)?.id || "";
  /** The same rule as the lists, for one work. */
  function suits(work, { age = null, unrated = true } = {}) {
    const r = sql("SELECT age, rated FROM works WHERE work = ?").get(work);
    return Boolean(r) && (age === null ? unrated || r.rated > 0 : r.age <= age);
  }
  const counts = () => sql("SELECT kino, fed, count(*) AS titles FROM theirs GROUP BY kino, fed").all();

  return { /** Whether our library was read once: before that, « nothing » would be wrong. */ ready: () => Boolean(meta("read")), hold, page, placeOf, keepPage, forget, only, search, row, copies, find, owned, ours, suits, counts, secret: meta("secret"), close: () => db.close() };
}
