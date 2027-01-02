// Where each person of this Kino is in the titles of the others: kept here, by work and not by file, and never told to anyone. The day such a
// title enters our own library, it goes to our server (handOver) and the film goes on from the same place. One file, /data/watch.db.
import { DatabaseSync } from "node:sqlite";

const START_S = 5;        // less is not a start
const DONE = 0.9;         // the credits are left aside
const TABLE = `CREATE TABLE IF NOT EXISTS marks (user TEXT, work TEXT, s INT, e INT, at INT, length INT, done INT, seen INT, PRIMARY KEY (user, work, s, e)) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS marks_seen ON marks (user, seen)`;

export function createMarks(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; ${TABLE}`);
  const ready = new Map();
  const sql = (q) => { if (!ready.has(q)) ready.set(q, db.prepare(q)); return ready.get(q); };
  const put = (user, work, s, e, at, length, done, seen) => sql("INSERT OR REPLACE INTO marks VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(user, work, s, e, at, length, done, seen);
  const one = (user, work, s, e) => sql("SELECT * FROM marks WHERE user = ? AND work = ? AND s = ? AND e = ?").get(user, work, s, e);

  return {
    /** The film is at this second. [s, e]: the episode, [0, 0] for a film. */
    note(user, work, [s, e], at, length, now) {
      const old = one(user, work, s, e);
      const over = length > 0 && at / length >= DONE;
      if (!over && at < START_S) return;
      put(user, work, s, e, over ? 0 : Math.round(at), Math.round(length) || old?.length || 0, over ? 1 : old?.done || 0, now);
    },
    /** Said by hand: seen, or not any more. */
    set(user, work, places, on, now) {
      for (const [s, e] of places) if (on) put(user, work, s, e, 0, one(user, work, s, e)?.length || 0, 1, now); else sql("DELETE FROM marks WHERE user = ? AND work = ? AND s = ? AND e = ?").run(user, work, s, e);
    },
    of: (user, work) => sql("SELECT s, e, at, length, done, seen FROM marks WHERE user = ? AND work = ?").all(user, work),
    /** The works this person was in last, the latest first, each with the place it stopped at. */
    latest: (user, max) => sql("SELECT * FROM (SELECT work, s, e, at, length, done, seen, row_number() OVER (PARTITION BY work ORDER BY seen DESC, s DESC, e DESC) AS n FROM marks WHERE user = ?) WHERE n = 1 ORDER BY seen DESC LIMIT ?").all(user, max),
    works: () => sql("SELECT DISTINCT work FROM marks").all().map((r) => r.work),
    all: (work) => sql("SELECT * FROM marks WHERE work = ?").all(work),
    drop: (user, work, s, e) => sql("DELETE FROM marks WHERE user = ? AND work = ? AND s = ? AND e = ?").run(user, work, s, e),
    close: () => db.close(),
  };
}

/** Titles of the others that we now have: each person's place goes to our server, then leaves this file. */
export async function settleMarks({ marks, ours, shared }) {
  for (const work of marks.works()) {
    const id = ours(work);
    if (!id) continue;
    const serie = work.startsWith("serie:");
    const episodes = serie ? await shared.episodesOf(id) : null;
    if (serie && !episodes) continue;
    for (const m of marks.all(work)) {
      const item = serie ? episodes.find((x) => (x.ParentIndexNumber ?? 1) === m.s && (x.IndexNumber ?? 0) === m.e)?.Id : id;
      if (item && await shared.handOver(m.user, item, { at: m.at, done: Boolean(m.done) })) marks.drop(m.user, work, m.s, m.e);
    }
  }
}
