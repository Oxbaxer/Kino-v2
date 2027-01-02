// Kino requests: files being downloaded first on a fast disk (Administration › Téléchargements), then put in their place in one
// go by qBittorrent. That disk is often the computer's own: it must never fill up. A download that does not fit is sent straight
// to the folder of the downloads, where it would end up anyway.
import { readFile, readdir, lstat, statfs } from "node:fs/promises";
import { join } from "node:path";

export const KEEP_FREE = 20e9;                         // always left free on the fast disk
const KINO = new Set(["radarr", "sonarr"]);
const PAUSED = new Set(["stoppedDL", "pausedDL"]);
const BUSY = new Set(["metaDL", "forcedMetaDL", "moving"]);   // size not known yet, or already on its way

async function bytesLeft(dir) {
  const s = await statfs(dir);
  return s.bavail * s.bsize;
}

/** Whether this folder is a disk of its own (the owner chose a fast one): another mount than the folder around it. */
export const isOwn = (dir, mountinfo) => mountinfo.split("\n").some((line) => line.split(" ")[4] === dir);

/** Whole GB left on the fast disk, or null when there is none. */
export async function fastFreeGb(dir, { mountinfo = () => readFile("/proc/self/mountinfo", "utf8"), freeOf = bytesLeft } = {}) {
  return isOwn(dir, await mountinfo()) ? Math.floor((await freeOf(dir)) / 1e9) : null;
}

/** Kino's downloads under way that are written in `dir`. */
export const inFast = (torrents, dir) => torrents.filter((t) => KINO.has(t.category) && t.progress < 1 && !BUSY.has(t.state) && t.download_path === dir);

/**
 * The downloads that do not fit on the fast disk. torrents: [{ hash, size, used, state }], used: what each already takes there;
 * free: bytes left there. Those under way are served first, then the ones nearest their end.
 */
export function tooBig(torrents, free, keep = KEEP_FREE) {
  const left = (t) => Math.max(0, t.size - t.used);
  const waiting = (t) => (PAUSED.has(t.state) ? 1 : 0);
  let room = free - keep;
  return [...torrents].sort((a, b) => waiting(a) - waiting(b) || left(a) - left(b)).filter((t) => {
    if (left(t) <= room) { room -= left(t); return false; }
    return left(t) > 0;
  });
}

/** What a file or a folder really takes on its disk, in bytes; 0 when it is not there yet. */
export async function usedBy(path) {
  const s = await lstat(path).catch(() => null);
  if (!s) return 0;
  if (!s.isDirectory()) return s.blocks * 512;
  const names = await readdir(path).catch(() => []);
  return (await Promise.all(names.map((n) => usedBy(join(path, n))))).reduce((a, b) => a + b, 0);
}

/** Looks once: sends away what does not fit. Returns the names sent. */
export async function keepRoom({ qbit, dir, mountinfo = () => readFile("/proc/self/mountinfo", "utf8"), freeOf = bytesLeft }) {
  if (!isOwn(dir, await mountinfo())) return [];
  const here = inFast(await qbit("/torrents/info"), dir);
  if (!here.length) return [];
  const sized = await Promise.all(here.map(async (t) => ({ ...t, used: await usedBy(t.content_path) })));
  const away = tooBig(sized, await freeOf(dir));
  for (const t of away) await qbit("/torrents/setDownloadPath", { id: t.hash, path: "" });
  return away.map((t) => t.name);
}
