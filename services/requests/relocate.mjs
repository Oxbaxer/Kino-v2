// Kino requests: a title already in the library goes to another catalogue (« Déplacer » on its page, administrators only).
// The catalogues are the server's libraries of the same kind. Radarr / Sonarr does the move, so new episodes follow; a title
// they do not know yet is given to them first, unmonitored: nothing is downloaded. Then the server scans its libraries.
// A folder may be seen under two names (/media/Film and /dossiers/Film): names are compared by what is really behind them.
// Server, disks and programs are given to createRelocation, so relocate.test.mjs runs without them.
import path from "node:path";
import { HttpError, InputError } from "./lib.mjs";
import { remember, restore } from "./carry.mjs";
import { trimSlash } from "./places.mjs";

const KINDS = { Movie: { kind: "movie", library: "movies" }, Series: { kind: "tv", library: "tvshows" } };
const ITEM_ID = /^[0-9a-f]{32}$/i;
const GB = 1e9;
const LOOK_MS = 5_000;
const LOOK_MAX_MS = 20 * 60_000;
const KEPT = 50;                // finished moves remembered, for the page that asked
const MAIN = "/media";

const inside = (p, root) => p === root || p.startsWith(root === "/" ? "/" : `${root}/`);
const unescape = (s) => s.replace(/\\([0-7]{3})/g, (_, n) => String.fromCharCode(parseInt(n, 8)));

/** The mounts of /proc/self/mountinfo: [{ at, disk, root }] (root: the folder of that disk shown at `at`). */
export function mountsOf(text) {
  return String(text).split("\n").map((l) => l.split(" ")).filter((f) => f.length > 5)
    .map((f) => ({ at: unescape(f[4]), disk: f[2], root: unescape(f[3]) }));
}

const mountOf = (p, mounts) => mounts.filter((m) => inside(p, m.at)).sort((a, b) => b.at.length - a.at.length)[0];

/** What is really behind a path: the same text for the same folder, whatever its name here. */
export function realOf(p, mounts) {
  const clean = trimSlash(p) || "/";
  const mount = mountOf(clean, mounts);
  return mount ? `${mount.disk}:${path.posix.join(mount.root, path.posix.relative(mount.at, clean))}` : clean;
}

/** The same folder named from Kino's main folder when it is in there: moving inside it is then instant, nothing is copied. */
export function fromMain(p, mounts) {
  const main = realOf(MAIN, mounts);
  const real = realOf(p, mounts);
  if (!inside(real, main)) return trimSlash(p);
  const named = path.posix.join(MAIN, path.posix.relative(main, real));
  return realOf(named, mounts) === real ? named : trimSlash(p);
}

/** Every folder of the libraries of a kind: [{ library, path, several }] (several: that library has more than one). */
export function shelvesOf(libraries, kind) {
  const type = Object.values(KINDS).find((k) => k.kind === kind).library;
  return (libraries || []).filter((l) => l.CollectionType === type)
    .flatMap((l) => (l.Locations || []).map((p) => ({ library: l.Name, path: trimSlash(p), several: l.Locations.length > 1 })));
}

/**
 * @param {object} d  server(route, method, body): the server's API; mounts(): mountinfo's text; isDir(path), canFile(path), diskOf(path);
 *   arr: { find(kind, same), adopt(kind, ids, folder), clash(from, to), move(arr, from, to) };
 *   minFreeGb(), onMoved({ kind, tmdbId, arr, root }), wait(ms).
 */
export function createRelocation(d) {
  const moves = new Map();      // item id → { state: waiting | moving | looking | done | failed, title, library, itemId, error, partly }
  let queue = Promise.resolve();

  const libraryItems = async () => (await d.server("/Items?Recursive=true&IncludeItemTypes=Movie,Series&Fields=Path&EnableImages=false"))?.Items || [];

  async function folderOf(item) {
    if (!item.Path) throw new HttpError(409, "Kino ne trouve pas les fichiers de ce titre.");
    return trimSlash(item.Type === "Series" || await d.isDir(item.Path) ? item.Path : path.posix.dirname(item.Path));
  }

  /** The title, its folder, the catalogue it is in and those it can go to. */
  async function look(itemId) {
    if (!ITEM_ID.test(itemId)) throw new InputError("Titre inconnu.");
    const [found, libraries, text] = await Promise.all([
      d.server(`/Items?Ids=${itemId}&Fields=Path,ProviderIds&EnableImages=false`), d.server("/Library/VirtualFolders"), d.mounts()]);
    const item = found?.Items?.[0];
    const type = KINDS[item?.Type];
    if (!type) throw new HttpError(404, "Ce titre n’est plus dans ta bibliothèque.");
    const mounts = mountsOf(text);
    const real = (p) => realOf(p, mounts);
    const folder = await folderOf(item);
    const all = shelvesOf(libraries, type.kind);
    const here = all.filter((s) => inside(real(folder), real(s.path))).sort((a, b) => real(b.path).length - real(a.path).length)[0] || null;
    const others = all.filter((s) => !here || real(s.path) !== real(here.path));
    const shelves = await Promise.all(others.map(async (s) => {
      const open = await d.canFile(s.path);
      const disk = open ? await d.diskOf(s.path).catch(() => null) : null;
      return { ...s, open, freeGb: disk && Math.floor(disk.free / GB) };
    }));
    return { item, kind: type.kind, folder, here, shelves, mounts, real };
  }

  async function view(itemId) {
    const { item, here, shelves } = await look(itemId);
    return { title: item.Name, current: here?.library || null, shelves, move: moves.get(itemId) || null };
  }

  /** What would make the move wrong, said before anything is touched. Returns the folder's new name. */
  async function check(seen, shelf) {
    const { folder, here, real, mounts } = seen;
    if (here && real(folder) === real(here.path)) {
      throw new HttpError(409, "Ce fichier est posé directement dans le dossier de la médiathèque, sans dossier à lui : range-le d’abord dans un dossier à son nom.");
    }
    const neighbour = (await libraryItems()).some((i) => i.Id !== seen.item.Id && i.Path && inside(real(i.Path), real(folder)));
    if (neighbour) throw new HttpError(409, "Le dossier de ce titre en contient d’autres : Kino ne le déplace pas.");
    const to = `${fromMain(shelf.path, mounts)}/${path.posix.basename(folder)}`;
    if (await d.arr.clash(folder, to)) throw new HttpError(409, "Ce catalogue contient déjà des fichiers du même nom pour ce titre : Kino ne les remplace pas.");
    return to;
  }

  async function roomIn(shelf, from, to, mounts, size) {
    if (mountOf(from, mounts) === mountOf(to, mounts)) return;   // the files only change folder: nothing is copied
    const disk = await d.diskOf(shelf.path);
    if (disk.free - size < d.minFreeGb() * GB) {
      throw new HttpError(409, `Pas assez de place sur ce disque : ${Math.floor(disk.free / GB)} Go libres aujourd’hui.`);
    }
  }

  const scanning = async () => (await d.server("/ScheduledTasks").catch(() => []) || []).some((x) => x.Key === "RefreshLibrary" && x.State !== "Idle");

  /** The title at its new place, once the server's scan is over: its id changes with it. Null when it takes too long. */
  async function seenAt(to, mounts) {
    await d.server("/Library/Refresh", "POST");
    for (let waited = 0; waited < LOOK_MAX_MS; waited += LOOK_MS) {
      await d.wait(LOOK_MS);
      const items = await libraryItems().catch(() => []);
      const item = items.find((i) => i.Path && inside(realOf(i.Path, mounts), realOf(to, mounts)));
      if (item && !(await scanning())) return { ...item, Path: item.Type === "Series" ? item.Path : to };
    }
    return null;
  }

  /**
   * The server leaves an emptied library folder alone (it could be a disk unplugged), so the last title of a catalogue would
   * stay listed there. Its entry is taken out, only once its folder is really gone: the server then has no file to delete.
   */
  async function forget(itemId, folder) {
    if (await d.isDir(folder) || !(await libraryItems()).some((i) => i.Id === itemId)) return;
    await d.server(`/Items/${itemId}`, "DELETE");
  }

  async function run(itemId, shelf, say) {
    const seen = await look(itemId);       // again: another move may have ended just before
    const to = await check(seen, shelf);
    const { kind, item, real, mounts } = seen;
    const from = fromMain(seen.folder, mounts);
    const ids = { tmdbId: Number(item.ProviderIds?.Tmdb) || 0, tvdbId: Number(item.ProviderIds?.Tvdb) || 0 };
    const arr = await d.arr.find(kind, (p) => real(p) === real(from)) || await d.arr.adopt(kind, ids, from);
    await roomIn(shelf, from, to, mounts, arr.size || 0);
    say({ state: "moving" });
    const memory = await remember(d.server, { ...item, Path: seen.folder });
    await d.arr.move(arr, from, to);
    await d.onMoved({ kind, tmdbId: ids.tmdbId, arr, root: path.posix.dirname(to), real });
    say({ state: "looking" });
    const moved = await seenAt(to, mounts);
    const failed = moved ? await restore(d.server, memory, moved) : 1;
    if (moved) await forget(itemId, seen.folder).catch((err) => console.error(`relocate: ${err.message}`));
    say({ state: "done", itemId: moved?.Id || null, partly: failed > 0 });
  }

  async function start(itemId, target) {
    const going = moves.get(itemId);
    if (going && !["done", "failed"].includes(going.state)) throw new HttpError(409, "Ce titre est déjà en train de changer de catalogue.");
    const seen = await look(itemId);
    const shelf = seen.shelves.find((s) => s.path === target);
    if (!shelf) throw new InputError("Ce catalogue n’existe plus.");
    if (!shelf.open) throw new HttpError(409, "Kino n’a pas le droit d’écrire dans ce dossier : autorise-le dans Administration › Médiathèques.");
    await check(seen, shelf);
    const say = (change) => moves.set(itemId, { ...moves.get(itemId), ...change });
    if (moves.size >= KEPT) moves.delete(moves.keys().next().value);
    moves.set(itemId, { state: "waiting", title: seen.item.Name, library: shelf.library, itemId: null, error: null, partly: false });
    queue = queue.then(() => run(itemId, shelf, say)).catch((err) => {
      console.error(`relocate: ${err.status ? err.message : err.stack}`);
      say({ state: "failed", error: err instanceof HttpError || err instanceof InputError ? err.message : "Le déplacement n’a pas abouti : réessaie dans quelques minutes." });
    });
    return moves.get(itemId);
  }

  return { view, start, state: (itemId) => moves.get(itemId) || null, idle: () => queue };
}
