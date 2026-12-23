// Kino backups, the copies kept on another disk: the owner picks a folder in Administration › Sauvegarde, the updater mounts it at
// /copies (services/updater/copies.mjs, KINO_BACKUP_COPY), and every backup of the server is copied there. A copy only goes when Kino
// removes that automatic backup; anything else in the folder is left alone. A file of ours marks the folder: without it the disk is
// not there (Docker shows an empty folder instead), and nothing is written.
import { copyFile, mkdir, readFile, readdir, rename, stat, unlink, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { HttpError } from "../keys/lib.mjs";

export const NAME = /^[A-Za-z0-9._-]+\.zip$/;
const MARK = ".kino-sauvegardes";
const QUIET_MS = 2 * 60_000;     // a backup still being written changes all the time
const DROP_MAX = 200;
const GONE = "Le disque des copies n’est pas branché, ou le dossier des copies a été supprimé.";
const FULL = "Il n’y a plus assez de place sur le disque des copies.";
const REFUSED = "Kino n’a pas pu écrire dans le dossier des copies.";

/** The folder as the owner knows it: « /run/desktop/mnt/host/e/… » is E:/… on Windows. */
export function shownFolder(source) {
  const drive = /^\/run\/desktop\/mnt\/host\/([a-z])(\/.*)?$/.exec(source || "");
  return drive ? `${drive[1].toUpperCase()}:${drive[2] || "/"}` : source || "";
}

/** The backups to copy: those missing there or cut short, left for later while they may still be being written. */
export function toCopy(here, there, { now, all = false }) {
  const sizes = new Map(there.map((f) => [f.name, f.size]));
  return here.filter((f) => sizes.get(f.name) !== f.size && (all || now - f.at >= QUIET_MS)).map((f) => f.name);
}

/** The copies of backups the server does not have (another Kino, or one removed by hand), newest first. */
export function onlyThere(here, there) {
  const known = new Set(here.map((f) => f.name));
  return there.filter((f) => !known.has(f.name)).sort((a, b) => b.at - a.at);
}

async function zips(dir) {
  const names = (await readdir(dir).catch((err) => { if (err.code === "ENOENT") return []; throw err; })).filter((n) => NAME.test(n));
  const files = await Promise.all(names.map(async (name) => {
    const s = await stat(path.join(dir, name)).catch(() => null);
    return s?.isFile() ? { name, size: s.size, at: s.mtimeMs } : null;
  }));
  return files.filter(Boolean);
}

/** Written under another name first: a copy cut short never passes for a whole one. */
async function put(name, from, to) {
  const part = path.join(to, `${name}.part`);
  try {
    await copyFile(path.join(from, name), part);
    const { atime, mtime } = await stat(path.join(from, name));
    await utimes(part, atime, mtime).catch(() => {});
    await rename(part, path.join(to, name));
  } catch (err) {
    await unlink(part).catch(() => {});
    throw err;
  }
}

/** source: the folder chosen (empty: none); here: the server's backups; there: where that folder is mounted; file: what is remembered. */
export function createCopier({ source, here, there, file }) {
  let memory = { source: null, lastAt: null, error: null, drop: [] };
  let queue = Promise.resolve();
  let busy = 0;
  const loaded = readFile(file, "utf8").then((s) => { const m = JSON.parse(s); memory = { ...memory, ...m, drop: Array.isArray(m.drop) ? m.drop : [] }; }).catch(() => {});
  const remember = async (change) => {
    memory = { ...memory, ...change };
    await writeFile(`${file}.tmp`, JSON.stringify(memory), { mode: 0o600 });
    await rename(`${file}.tmp`, file);
  };
  const inTurn = (work) => {
    busy += 1;
    const turn = queue.then(() => loaded).then(work).finally(() => { busy -= 1; });
    queue = turn.catch(() => {});
    return turn;
  };
  const isThere = () => stat(path.join(there, MARK)).then(() => true, () => false);

  async function sync(all, accept) {
    try {
      // A folder just chosen is marked once; the same one without its mark is a disk that is not there.
      if (accept || memory.source !== source) await writeFile(path.join(there, MARK), "Kino\n");
      if (!(await isThere())) throw Object.assign(new Error(GONE), { plain: true });
      for (const name of memory.drop) await unlink(path.join(there, name)).catch((err) => { if (err.code !== "ENOENT") throw err; });
      for (const name of toCopy(await zips(here), await zips(there), { now: Date.now(), all })) await put(name, here, there);
      await remember({ source, lastAt: new Date().toISOString(), error: null, drop: [] });
    } catch (err) {
      if (!err.plain) console.error(`backup: copy failed (${err.code || err.message})`);
      await remember({ error: err.plain ? err.message : err.code === "ENOSPC" ? FULL : REFUSED }).catch(() => {});
    }
  }

  return {
    /** Copies what is missing. all: even what was just written; accept: the owner says this folder is the right one. */
    sync: ({ all = false, accept = false } = {}) => (source ? inTurn(() => sync(all, accept)) : Promise.resolve()),
    /** Automatic backups Kino removed: their copies go at the next copy. */
    drop: (names) => (source && names.length ? inTurn(() => remember({ drop: [...new Set([...memory.drop, ...names])].filter((n) => NAME.test(n)).slice(-DROP_MAX) })) : Promise.resolve()),
    /** Puts a copy back among the server's backups, so that it can go back to it. */
    bring: (name) => inTurn(async () => {
      if (!source || !NAME.test(String(name)) || !(await isThere())) throw new HttpError(404, GONE);
      const [mine, copies] = await Promise.all([zips(here), zips(there)]);
      if (!onlyThere(mine, copies).some((f) => f.name === name)) throw new HttpError(404, "Cette sauvegarde n’est plus dans le dossier des copies.");
      await mkdir(here, { recursive: true });   // a Kino that never made a backup has no such folder yet
      await put(name, there, here);
    }),
    async view() {
      await loaded;
      if (!source) return { path: null };
      const ready = await isThere();
      const [mine, copies] = ready ? await Promise.all([zips(here), zips(there)]).catch(() => [[], []]) : [[], []];
      return {
        path: shownFolder(source), busy: busy > 0, count: copies.length, lastAt: memory.lastAt,
        error: memory.error || (ready || busy > 0 || memory.source !== source ? null : GONE),
        elsewhere: onlyThere(mine, copies).slice(0, 50).map((f) => ({ name: f.name, at: new Date(f.at).toISOString() })),
      };
    },
  };
}
