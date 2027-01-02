// Keeps our catalogue up to date: our own titles (scan), those of the others (sync), and their pictures, fetched when a page shows them and
// kept in a folder of limited size. One thing at a time for each Kino, so that a hundred of them stay a light load.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { pictureType } from "./shared.mjs";

const SCAN_MS = 12 * 3_600_000;   // everything is read again at least this often
const SLACK_MS = 5 * 60_000;
const AT_ONCE = 4;
const PAGES = 500;
const SOON_MS = 2_000;
const TOGETHER_MS = 40;           // pictures of one screen are asked for in the same message
const BATCH = { poster: 6, back: 1 };
const AGAIN_MS = 5 * 60_000;      // a picture that did not come is not asked for at once again
const WAITING = 600;

export function createExchange({ hub, catalog, shared, dir, onScan = async () => {}, room = 300_000_000, now = Date.now }) {
  // ---------- Ours ----------

  let scanned = { at: 0, text: "" };
  let scanning = null;

  /** Reads our library when it changed, and tells the members. Needed even by who lends nothing: what we have is not shown as the others'. */
  function scan() {
    scanning ??= (async () => {
      const began = now();
      const stamp = await shared.stamp(scanned.at ? scanned.at - SLACK_MS : 0);
      if (!stamp) return;
      const old = began - scanned.at > SCAN_MS;
      if (!old && stamp.text === scanned.text && !stamp.late) return;
      const all = await shared.scan();
      if (!all) return;
      const changes = catalog.hold(all);
      scanned = { at: began, text: stamp.text };
      if (changes) hub.tellFresh();
      await onScan();
    })().finally(() => { scanning = null; });
    return scanning;
  }

  // ---------- Theirs ----------

  const running = new Map();   // "kino fed" → the visit under way

  /** Asks a member what changed since last time, page after page. */
  function sync(link) {
    const key = `${link.kino} ${link.fed}`;
    if (!running.has(key)) running.set(key, visit(link).finally(() => running.delete(key)));
    return running.get(key);
  }
  const still = (link) => hub.links().some((l) => l.kino === link.kino && l.fed === link.fed);

  async function visit(link) {
    for (let i = 0; i < PAGES; i += 1) {
      const place = catalog.placeOf(link.kino, link.fed);
      const answer = await hub.ask(link, "catalog", { token: place?.token || "", since: place?.seq || 0 });
      if (!still(link)) return;
      // Refused: cut, or nothing lent. No answer: what we know stays.
      if (answer?.status === 403) { catalog.forget(link.kino, link.fed); return; }
      if (answer?.status !== 200) return;
      const more = catalog.keepPage(link.kino, link.fed, answer.data, now());
      if (!more) return;
      await new Promise(setImmediate);   // our pages come first
    }
  }

  async function syncAll() {
    const links = hub.links();
    catalog.only(links);
    const todo = [...links].sort(() => Math.random() - 0.5);
    await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (todo.length) await sync(todo.pop()); }));
  }

  /** Links that are gone lose their titles now; new ones are visited. Called at each change of the federations. */
  function follow() {
    const links = hub.links();
    catalog.only(links);
    for (const l of links) if (!catalog.placeOf(l.kino, l.fed)) soon(l);
    // In a federation for the first time: our library is read now, the others are waiting for it.
    if (links.length && !scanned.at) scan().catch(quiet);
  }
  /** Those we have nothing from yet: not ready last time, or just back. */
  async function retry() { for (const l of hub.links()) if (!l.silent && !catalog.placeOf(l.kino, l.fed)) await sync(l); }

  const later = new Map();
  function soon(link) {
    const key = `${link.kino} ${link.fed}`;
    if (later.has(key)) return;
    later.set(key, setTimeout(() => { later.delete(key); if (still(link)) sync(link).catch(quiet); }, SOON_MS).unref());
  }
  /** A member says that something changed at its place. */
  const fresh = (kino, fed) => { const link = hub.links().find((l) => l.kino === kino && l.fed === fed); if (link) soon(link); };
  const quiet = (err) => console.error(`federation: ${err.message}`);

  // ---------- Pictures ----------

  const queues = new Map();   // "kino what" → { link, what, asked: Map(id → [resolve]) }
  const missing = new Map();  // file → when
  let waiting = 0;
  const nameOf = (row, what) => createHash("sha256").update([row.kino, row.id, what, row.body[what]].join(" ")).digest("hex");

  async function flush(key) {
    const q = queues.get(key);
    while (q.asked.size) {
      const some = [...q.asked].slice(0, BATCH[q.what]);
      const answer = still(q.link) ? await hub.ask(q.link, "picture", { what: q.what, titles: some.map(([id]) => id) }) : null;
      for (const [id, tell] of some) {
        const sent = answer?.status === 200 ? answer.data?.pictures?.[id] : null;
        const bytes = typeof sent === "string" ? Buffer.from(sent, "base64") : null;
        q.asked.delete(id);
        tell.forEach((t) => t(bytes && pictureType(bytes) ? bytes : null));
      }
    }
    queues.delete(key);
  }

  function fetchPicture(row, what) {
    const key = `${row.kino} ${row.fed} ${what}`;
    if (!queues.has(key)) {
      queues.set(key, { link: { kino: row.kino, fed: row.fed }, what, asked: new Map() });
      setTimeout(() => flush(key).catch((err) => { queues.get(key)?.asked.forEach((tell) => tell.forEach((t) => t(null))); queues.delete(key); quiet(err); }), TOGETHER_MS);
    }
    const { asked } = queues.get(key);
    return new Promise((resolve) => { asked.set(row.id, [...(asked.get(row.id) || []), resolve]); });
  }

  /** The picture of a title lent to us, { type, bytes }, or null. */
  async function picture(row, what) {
    if (!row.body[what]) return null;
    const name = nameOf(row, what), file = path.join(dir, name);
    const kept = await readFile(file).catch(() => null);
    if (kept) { utimes(file, new Date(), new Date()).catch(() => {}); return { type: pictureType(kept), bytes: kept }; }
    if (now() - (missing.get(name) || -Infinity) < AGAIN_MS || waiting >= WAITING) return null;
    waiting += 1;
    const bytes = await fetchPicture(row, what).finally(() => { waiting -= 1; });
    if (!bytes) { if (missing.size > 5_000) missing.clear(); missing.set(name, now()); return null; }
    // Kept for next time if it can be: a full disk does not hide the picture.
    await settleFile(file, bytes);
    return { type: pictureType(bytes), bytes };
  }
  async function settleFile(file, bytes) {
    const own = `${file}.${Math.random().toString(36).slice(2)}.new`;
    try { await mkdir(dir, { recursive: true }); await writeFile(own, bytes); await rename(own, file); } catch { await rm(own, { force: true }).catch(() => {}); }
  }

  /** Beyond the room given, the pictures not looked at for the longest time go. */
  async function tidy() {
    const files = [];
    for (const name of await readdir(dir).catch(() => [])) { const s = await stat(path.join(dir, name)).catch(() => null); if (s) files.push({ name, size: s.size, at: s.mtimeMs }); }
    let total = files.reduce((sum, f) => sum + f.size, 0);
    for (const f of files.sort((a, b) => a.at - b.at)) {
      if (total <= room) break;
      await rm(path.join(dir, f.name), { force: true }).catch(() => {});
      total -= f.size;
    }
  }

  return { scan, sync, syncAll, retry, follow, fresh, picture, tidy, busy: () => running.size };
}
