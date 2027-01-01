// Kino updater, a folder copied to another disk (move.mjs says when). Runs in a short-lived container with no network: /from, /to.
//   node transfer.mjs copy    everything, while Kino is running: nothing is switched, a second run goes on where the first stopped
//   node transfer.mjs last    what changed since, once the programs that write there are stopped; then every file is checked
//   node transfer.mjs done    Kino now uses /to: the old folder is remembered (RECORD), its files stay
//   node transfer.mjs clean   erases from /from what this copied, unchanged since, and still present in /to
// Nothing of the owner's is ever overwritten: /to must be empty, or hold our own unfinished copy of the same folder (MARK).
// Two names of one file (a film in the library and still shared by qBittorrent) stay one file when the disk allows it.
import { constants, promises as fs } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export const MARK = ".kino-transfert";             // in /to while it is being filled: first line the source, then each file copied
export const LIST = ".kino-ancienne-copie";        // in /from once checked: [path, size, date] of each file copied
export const RECORD = "ancienne-copie.json";       // beside this file, never in Git: the old folders still there
const PART = ".kino-part";
const SYSTEM = /^(\$RECYCLE\.BIN|System Volume Information|lost\+found|\.Trash.*|@eaDir|#recycle)$/i;
const BUFFER = 4 * 1024 * 1024;
const SPARE = 1024 ** 3;                           // left free on the disk
const DATE_MS = 2000;                              // exFAT keeps even seconds only
const SAY_MS = 5000;

const failure = (reason, extra = {}) => Object.assign(new Error(reason), { reason, ...extra });
const isGone = (err) => err.code === "ENOENT";
const gone = (err) => { if (isGone(err)) return null; throw err; };
const sameFile = (a, b) => Boolean(b) && a.size === b.size && Math.abs(a.date - b.date) <= DATE_MS;

/** Everything in a folder: { dirs: [{ rel, … }], files: [{ rel, size, date, mode, uid, gid, id }], links: [{ rel, target }] }. */
export async function listing(root, skip = []) {
  const out = { dirs: [], files: [], links: [] };
  const left = new Set(skip);
  async function walk(rel) {
    const names = await fs.readdir(join(root, rel)).catch((err) => { if (rel && isGone(err)) return []; throw failure("read", { file: rel }); });
    for (const name of names) {
      const path = rel ? `${rel}/${name}` : name;
      if ((!rel && (SYSTEM.test(name) || name === MARK || name === LIST)) || left.has(path)) continue;
      const s = await fs.lstat(join(root, path), { bigint: true }).catch((err) => { if (isGone(err)) return null; throw failure("read", { file: path }); });
      if (!s) continue;
      const entry = { rel: path, size: Number(s.size), date: Number(s.mtimeMs), mode: Number(s.mode) & 0o7777, uid: Number(s.uid), gid: Number(s.gid) };
      if (s.isDirectory()) { out.dirs.push(entry); await walk(path); }
      // More than one name on the disk: they share the same number (64 bits on Windows, hence bigint).
      else if (s.isFile()) out.files.push({ ...entry, id: s.nlink > 1n ? `${s.dev}:${s.ino}:${s.size}` : null });
      else if (s.isSymbolicLink()) out.links.push({ rel: path, target: await fs.readlink(join(root, path)) });
    }
  }
  await walk("");
  return out;
}

/** Our unfinished copy of this folder, or a new one. The paths it copied; refused when the folder holds anything else. */
async function claim(to, source) {
  const text = await fs.readFile(join(to, MARK), "utf8").catch(gone);
  const [head, ...lines] = (text || "").split("\n");
  if (text && head === JSON.stringify(source)) {
    // The last line may have been cut by a power failure.
    return new Set(lines.flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } }));
  }
  const others = (await fs.readdir(to)).filter((n) => !SYSTEM.test(n) && n !== ".ignore");
  if (text || others.length) throw failure("taken");
  await fs.writeFile(join(to, MARK), `${JSON.stringify(source)}\n`).catch(() => { throw failure("write"); });
  return new Set();
}

/** Whether this disk lets one file have two names. */
async function mayLink(to) {
  const [a, b] = [join(to, `.a${PART}`), join(to, `.b${PART}`)];
  try {
    await fs.writeFile(a, "");
    await fs.link(a, b);
    return true;
  } catch { return false; } finally {
    await fs.rm(a, { force: true });
    await fs.rm(b, { force: true });
  }
}

const writeReason = (err) => ({ ENOSPC: "room", EDQUOT: "room", EFBIG: "big" }[err.code] || "write");

/** The bytes of one file, read ahead while the last ones are written: two disks work at once. */
async function pour(from, part, file, tick) {
  const src = await fs.open(from, constants.O_RDONLY).catch((err) => { if (isGone(err)) throw err; throw failure("read", { file }); });
  let dst;
  let next = null;
  let size = 0;
  try {
    dst = await fs.open(part, "w").catch((err) => { throw failure(writeReason(err), { file }); });
    const buffers = [Buffer.allocUnsafe(BUFFER), Buffer.allocUnsafe(BUFFER)];
    const read = (i) => src.read(buffers[i], 0, BUFFER, null).then((r) => ({ n: r.bytesRead }), () => ({ bad: true }));
    next = read(0);
    for (let i = 0; ; i = 1 - i) {
      const { n, bad } = await next;
      next = null;
      if (bad) throw failure("read", { file });
      if (!n) break;
      next = read(1 - i);
      for (let at = 0; at < n;) at += (await dst.write(buffers[i], at, n - at).catch((err) => { throw failure(writeReason(err), { file }); })).bytesWritten;
      size += n;
      tick(n);
    }
    await dst.sync().catch((err) => { throw failure(writeReason(err), { file }); });
    return size;
  } finally {
    await next;
    await src.close();
    await dst?.close().catch(() => {});
  }
}

/** Rights and owner as they were, where the disk keeps them (a Windows one does not). */
async function dress(path, s) {
  await fs.chown(path, s.uid, s.gid).catch(() => {});
  await fs.chmod(path, s.mode).catch(() => {});
}

/**
 * One pass from a folder to another. say(line) gives its progress. last: nothing writes in `from` any more, so what left it leaves `to`
 * as well (only what we copied), then everything is checked and written down in `from` (LIST).
 */
export async function copyPass({ from, to, source, skip = [], last = false, say = () => {} }) {
  const ours = await claim(to, source);
  const have = await listing(from, skip);
  const there = new Map((await listing(to)).files.map((f) => [f.rel, f]));
  for (const rel of there.keys()) if (rel.endsWith(PART)) { await fs.rm(join(to, rel), { force: true }); there.delete(rel); }

  const todo = have.files.filter((f) => !sameFile(f, there.get(f.rel)));
  const foreign = todo.find((f) => there.has(f.rel) && !ours.has(f.rel));
  if (foreign) throw failure("taken", { file: foreign.rel });
  const linking = have.files.some((f) => f.id) && await mayLink(to);
  const copied = new Map();                        // one file's number → its name in `to`
  for (const f of have.files) if (linking && f.id && sameFile(f, there.get(f.rel))) copied.set(f.id, f.rel);
  const weigh = (files, known) => files.reduce((sum, f) => {
    if (linking && f.id) { if (known.has(f.id)) return sum; known.add(f.id); }
    return sum + f.size;
  }, 0);
  const total = weigh(have.files, new Set());
  const need = weigh(todo, new Set(copied.keys()));
  const disk = await fs.statfs(to);
  const free = disk.bavail * disk.bsize;
  if (need && free < need + SPARE) {
    if (!ours.size) await fs.rm(join(to, MARK), { force: true });   // nothing copied yet: the folder is left as it was
    throw failure("room", { need: need + SPARE, free });
  }

  let done = total - need;
  let said = 0;
  const tick = (n) => {
    done += n;
    if (Date.now() - said < SAY_MS) return;
    said = Date.now();
    say(`KINO_STEP ${last ? "finish" : "move"}`);
    say(`KINO_PROGRESS ${Math.min(done, total)} ${total}`);
  };
  tick(0);

  const wrong = (file) => (err) => { throw err.reason ? err : failure(writeReason(err), { file }); };
  const top = await fs.stat(from);                 // Docker makes a new folder for root only: Radarr and Sonarr must write in it
  await dress(to, { uid: top.uid, gid: top.gid, mode: top.mode & 0o7777 });
  for (const d of have.dirs) {
    await fs.mkdir(join(to, d.rel), { recursive: true }).catch(wrong(d.rel));
    await dress(join(to, d.rel), d);
  }
  for (const f of todo) {
    const [end, part] = [join(to, f.rel), join(to, f.rel + PART)];
    await fs.appendFile(join(to, MARK), `${JSON.stringify(f.rel)}\n`).catch(wrong(f.rel));
    ours.add(f.rel);
    try {
      await fs.mkdir(dirname(end), { recursive: true });
      const twin = linking && f.id && copied.get(f.id);
      if (!twin || !await fs.link(join(to, twin), part).then(() => true, () => false)) {
        const before = done;
        const size = await pour(join(from, f.rel), part, f.rel, tick);
        const now = await fs.stat(join(from, f.rel));
        // Still being downloaded: left for the next pass, when nothing writes any more.
        if (size !== f.size || !sameFile(f, { size: now.size, date: now.mtimeMs })) {
          await fs.rm(part, { force: true });
          done = before;
          continue;
        }
        await dress(part, f);
        await fs.utimes(part, f.date / 1000, f.date / 1000);
      }
      await fs.rename(part, end);
      if (linking && f.id) copied.set(f.id, f.rel);
    } catch (err) {
      await fs.rm(part, { force: true }).catch(() => {});
      if (isGone(err) && !await fs.stat(join(from, f.rel)).catch(() => null)) continue;   // erased in the meantime
      wrong(f.rel)(err);
    }
  }
  for (const l of have.links) {
    if (await fs.readlink(join(to, l.rel)).catch(() => null) === l.target) continue;
    await fs.symlink(l.target, join(to, l.rel)).catch(wrong(l.rel));
  }
  if (last) await settle({ from, to, skip, ours });
  said = 0;
  tick(0);
}

/** The end of the last pass: what left `from` leaves `to`, every file is checked, and the list of what was copied is kept in `from`. */
async function settle({ from, to, skip, ours }) {
  const have = await listing(from, skip);
  const names = new Set(have.files.map((f) => f.rel));
  for (const rel of ours) if (!names.has(rel)) await fs.rm(join(to, rel), { force: true });
  const there = new Map((await listing(to)).files.map((f) => [f.rel, f]));
  const bad = have.files.find((f) => !sameFile(f, there.get(f.rel)));
  if (bad) throw failure("check", { file: bad.rel });
  for (const d of [...have.dirs].reverse()) await fs.utimes(join(to, d.rel), d.date / 1000, d.date / 1000).catch(() => {});
  await fs.writeFile(join(from, LIST), JSON.stringify(have.files.map((f) => [f.rel, f.size, f.date]))).catch(() => {});
}

/** Erases the old copy: only the files copied, as they were then, and that are still in the new place (`own`: Kino's own unfinished downloads, which leave it once complete). Returns how many were kept. */
export async function clean({ from, to, own = false, say = () => {} }) {
  const text = await fs.readFile(join(from, LIST), "utf8").catch(gone);
  if (text === null) return 0;
  const list = JSON.parse(text);
  let kept = 0;
  let said = 0;
  for (const [i, [rel, size, date]] of list.entries()) {
    const old = await fs.lstat(join(from, rel)).catch(gone);
    if (old) {
      const now = await fs.stat(join(to, rel)).catch(() => null);
      if (sameFile({ size, date }, { size: old.size, date: old.mtimeMs }) && (own || now?.size === size)) await fs.rm(join(from, rel));
      else kept += 1;
    }
    if (Date.now() - said > SAY_MS) { said = Date.now(); say("KINO_STEP clean"); say(`KINO_PROGRESS ${i + 1} ${list.length}`); }
  }
  for (const d of (await listing(from)).dirs.reverse()) await fs.rmdir(join(from, d.rel)).catch(() => {});   // only empty ones go
  await fs.rm(join(from, LIST), { force: true });
  return kept;
}

/** The old folders still there: [{ what, path, to, at }]. */
export async function records(dir) {
  const text = await fs.readFile(join(dir, RECORD), "utf8").catch(() => "[]");
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list.filter((r) => typeof r?.path === "string" && typeof r?.what === "string" && typeof r?.to === "string") : [];
  } catch { return []; }
}
const keep = (dir, list) => fs.writeFile(join(dir, RECORD), JSON.stringify(list, null, 2));

async function main(action, env) {
  const say = (line) => console.log(line);
  const [from, to, here] = ["/from", "/to", import.meta.dirname];
  const move = JSON.parse(env.KINO_WHAT);          // { what, from, to, skip }
  if (action === "copy" || action === "last") return copyPass({ from, to, source: move.from, skip: move.skip, last: action === "last", say });
  const others = (await records(here)).filter((r) => r.path !== move.from);
  if (action === "done") {
    await fs.rm(join(to, MARK), { force: true });
    if (move.what === "temp") return clean({ from, to, own: true });   // nothing of the owner's: no old copy to look after
    if (await fs.stat(join(from, LIST)).catch(() => null)) await keep(here, [...others, { what: move.what, path: move.from, to: move.to, at: new Date().toISOString() }]);
    return undefined;
  }
  say("KINO_STEP clean");
  const kept = move.gone ? 0 : await clean({ from, to, say });
  await keep(here, others);
  say(`KINO_KEPT ${kept}`);
  return say("KINO_DONE");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // First process of its container: a stop asked from the page would otherwise be ignored.
  process.on("SIGTERM", () => process.exit(143));
  main(process.argv[2], process.env).catch((err) => {
    console.error(err.stack);
    if (err.file) console.log(`KINO_FILE ${JSON.stringify(err.file)}`);
    if (err.need) console.log(`KINO_ROOM ${err.need} ${err.free}`);
    console.log(`KINO_FAIL ${err.reason || "move"}`);
    process.exitCode = 1;
  });
}
