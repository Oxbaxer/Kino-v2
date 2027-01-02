// Kino requests: what the service asks Radarr (films) and Sonarr (series) for an approval
// (docs/contrats/requests-contract.md). A title is added unmonitored the first time the administrator
// looks at its sources, so nothing downloads before « Valider »; « Valider » monitors it, grabs the
// chosen sources and lets Radarr / Sonarr search the rest. Read by server.mjs.
import { constants } from "node:fs";
import { access, chmod, mkdir, readFile, readdir, statfs } from "node:fs/promises";
import path from "node:path";
import { APPS, appClient, prowlarrClient, qbitCall, qbitUploadTorrent } from "./link.mjs";
import { HttpError, ALREADY, notAiredYet, refusalMessage, seasonCounts, seasonsWanted, startEach } from "./lib.mjs";
import { profilePlan } from "./sources.mjs";
import { isAdded, trimSlash } from "./places.mjs";

const SEARCH_TIMEOUT_MS = 150_000;   // a release search asks every indexer
const SEARCH_PACE_MS = 2_500;      // minimum gap between live tracker searches to avoid 429 rate-limit bans
const GRAB_TIMEOUT_MS = 60_000;
const LOOKUP_TIMEOUT_MS = 5_000;   // someone is looking at the title's sheet
const NAMES = { radarr: "Radarr", sonarr: "Sonarr" };
const MEDIA = "/media";

let lastSearchAt = 0;
let searchChain = Promise.resolve();

/** Serializes live indexer searches with a gentle gap so private trackers do not trigger 1-hour 429 bans. */
function paceSearch(fn) {
  const run = searchChain.then(async () => {
    const wait = lastSearchAt + SEARCH_PACE_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      return await fn();
    } finally {
      lastSearchAt = Date.now();
    }
  });
  searchChain = run.catch(() => {});
  return run;
}

/** Calls Radarr or Sonarr; a failure becomes a short French message (details in the log only). */
async function ask(service, method, route, body, timeoutMs) {
  const call = await appClient(service).catch((err) => {
    console.error(`arr: ${service} key: ${err.message}`);
    throw new HttpError(503, `${NAMES[service]} n’est pas installé ou pas encore démarré.`);
  });
  try {
    return await call(method, route, body, timeoutMs);
  } catch (err) {
    console.error(`arr: ${service} ${method} ${route.split("?")[0]}: ${err.message}`);
    if (err.name === "TimeoutError") throw new HttpError(504, `${NAMES[service]} met trop de temps à répondre : réessaie dans un instant.`);
    if (/\b409[:.]\s*Conflict/i.test(`${err.message} ${JSON.stringify(err.body ?? "")}`)) throw new HttpError(ALREADY, "Ce téléchargement est déjà dans la liste.");
    if (err.status >= 400 && err.status < 500) throw new HttpError(502, refusalMessage(service, err.body));
    throw new HttpError(502, `${NAMES[service]} ne répond pas : réessaie dans un instant.`);
  }
}

/** The quality profile for the wanted resolution (Administration › Demandes), Kino's 4K one made when missing. */
async function profileId(service, resolution) {
  const plan = profilePlan(await ask(service, "GET", "/qualityprofile"), resolution);
  if (!plan) throw new HttpError(502, `${NAMES[service]} n’a aucun profil de qualité.`);
  if (plan.id !== undefined) return plan.id;
  return (await ask(service, "POST", "/qualityprofile", plan.create)).id;
}

async function ensureMovie(request, { root, folder }, resolution) {
  const found = await ask("radarr", "GET", `/movie?tmdbId=${request.tmdbId}`);
  if (found?.length) return { service: "radarr", id: found[0].id, added: false };
  if (root) await openRoot("radarr", root);
  const lookup = await ask("radarr", "GET", `/movie/lookup/tmdb?tmdbId=${request.tmdbId}`);
  const made = await ask("radarr", "POST", "/movie", {
    ...lookup,
    qualityProfileId: await profileId("radarr", resolution),
    ...(folder ? { path: folder } : { rootFolderPath: root }),
    monitored: false,
    minimumAvailability: "released",
    addOptions: { searchForMovie: false, monitor: "none" },
  });
  return { service: "radarr", id: made.id, added: true };
}

async function ensureSeries(request, { root, folder }, resolution) {
  if (!request.tvdbId) throw new HttpError(409, "TMDb ne connaît pas l’identifiant TheTVDB de cette série : Sonarr ne peut pas la trouver.");
  const found = await ask("sonarr", "GET", `/series?tvdbId=${request.tvdbId}`);
  if (found?.length) return { service: "sonarr", id: found[0].id, added: false };
  await openRoot("sonarr", root);
  const [lookup] = await ask("sonarr", "GET", `/series/lookup?term=tvdb:${request.tvdbId}`);
  if (!lookup) throw new HttpError(404, "Sonarr ne trouve pas cette série.");
  const made = await ask("sonarr", "POST", "/series", {
    ...lookup,
    qualityProfileId: await profileId("sonarr", resolution),
    ...(folder ? { path: folder } : { rootFolderPath: root }),
    seasonFolder: true,
    monitored: false,
    monitorNewItems: "none",
    seasons: (lookup.seasons || []).map((s) => ({ ...s, monitored: false })),
    addOptions: { monitor: "none", searchForMissingEpisodes: false, searchForCutoffUnmetEpisodes: false },
  });
  const arr = { service: "sonarr", id: made.id, added: true };
  await settled("sonarr");   // before its episodes are known, a search answers at once that there is nothing
  if (folder) await rescan(arr, { wait: true });   // the episodes already there count: nothing asks for them again
  return arr;
}

/**
 * The title in Radarr / Sonarr, added unmonitored at its place ({ root, folder }, places.mjs) when missing: { service, id, added }.
 * A new title gets the quality profile of `resolution` (720, 1080 or 2160); one already there keeps its own.
 */
export function ensureTitle(request, place, resolution) {
  return request.kind === "movie" ? ensureMovie(request, place, resolution) : ensureSeries(request, place, resolution);
}

const itemRoute = (arr) => (arr.service === "radarr" ? `/movie/${arr.id}` : `/series/${arr.id}`);

/** Where Radarr / Sonarr files a title now: { path, root, files } (files: how many it already has there). */
export async function placeOf(arr) {
  const item = await ask(arr.service, "GET", itemRoute(arr));
  const files = arr.service === "radarr" ? Number(Boolean(item.hasFile)) : Number(item.statistics?.episodeFileCount) || 0;
  return { path: trimSlash(item.path), root: trimSlash(item.rootFolderPath) || path.posix.dirname(trimSlash(item.path)), files };
}

const serviceOf = (kind) => (kind === "movie" ? "radarr" : "sonarr");
const sizeOfItem = (item) => Number(item.sizeOnDisk ?? item.statistics?.sizeOnDisk) || 0;

/** The title whose folder passes `same`: { service, id, size }, or null when Radarr / Sonarr does not have it. */
export async function findAt(kind, same) {
  const service = serviceOf(kind);
  const item = (await ask(service, "GET", kind === "movie" ? "/movie" : "/series")).find((x) => same(trimSlash(x.path)));
  return item ? { service, id: item.id, size: sizeOfItem(item) } : null;
}

/**
 * Gives Radarr / Sonarr a title already in the library, in the folder it has: unmonitored, so nothing is downloaded.
 * One they know without any file (asked, never arrived) takes that folder; with files elsewhere, it is in two copies.
 */
export async function adopt(kind, { tmdbId, tvdbId }, folder) {
  const service = serviceOf(kind);
  const id = kind === "movie" ? tmdbId : tvdbId;
  if (!id) throw new HttpError(409, "Kino n’a pas reconnu ce titre : corrige d’abord son identification, puis réessaie.");
  const [known] = await ask(service, "GET", kind === "movie" ? `/movie?tmdbId=${id}` : `/series?tvdbId=${id}`) || [];
  let arr;
  if (known) {
    arr = { service, id: known.id };
    if ((await placeOf(arr)).files) throw new HttpError(409, "Ce titre est en deux exemplaires dans ta bibliothèque : Kino ne sait pas lequel déplacer.");
    await pathTo(arr, folder, false);
  } else {
    await openRoot(service, path.posix.dirname(folder));
    arr = await (kind === "movie" ? ensureMovie({ tmdbId }, { folder }) : ensureSeries({ tvdbId }, { root: path.posix.dirname(folder), folder }));
  }
  await rescan(arr, { wait: true });
  return { service, id: arr.id, size: sizeOfItem(await ask(service, "GET", itemRoute(arr))) };
}

async function pathTo(arr, folder, moveFiles) {
  const item = await ask(arr.service, "GET", itemRoute(arr));
  await ask(arr.service, "PUT", `${itemRoute(arr)}?moveFiles=${moveFiles}`, { ...item, rootFolderPath: path.posix.dirname(folder), path: folder });
}

/** Whether a file of `from` has its name taken in `to`. */
export async function clash(from, to) {
  const there = new Set(await filesUnder(to));
  return there.size > 0 && (await filesUnder(from)).some((f) => there.has(f));
}

/** Moves a title with everything in its folder, and waits for the end, even hours (another disk). */
export async function moveTitle(arr, from, to) {
  await notMoving(arr.service);
  const root = path.posix.dirname(to);
  await openRoot(arr.service, root);
  await knowRoot(arr.service, root);
  if ((await placeOf(arr)).path !== from) await pathTo(arr, from, false);   // the same folder under its other name
  await pathTo(arr, to, true);
  await movesOver(arr.service);
  // On a failure Radarr / Sonarr puts the former path back, and says it only in its own log.
  if ((await placeOf(arr)).path !== to || !(await filesUnder(to)).length) {
    throw new HttpError(502, `${NAMES[arr.service]} n’a pas pu déplacer ces fichiers : ils sont restés à leur place.`);
  }
  await rescan(arr);
}

/** Names of every file under a folder, relative to it; none when it is not there. */
const filesUnder = (dir) => readdir(dir, { recursive: true, withFileTypes: true })
  .then((list) => list.filter((e) => !e.isDirectory()).map((e) => path.posix.relative(dir, path.posix.join(e.parentPath, e.name)).toLowerCase()), () => []);

/**
 * Files a title in another folder. What it already has there follows only when `move` says so, and never over a file of
 * the same name. Radarr / Sonarr then look at what the new folder holds.
 */
export async function placeTitle(arr, { root, folder }, { move = false } = {}) {
  const now = await placeOf(arr);
  if (now.path === folder) return;
  if (now.files && !move) throw new HttpError(409, "Des fichiers de ce titre sont déjà rangés ailleurs : confirme leur déplacement.");
  await openRoot(arr.service, root);
  if (now.files) {
    await notMoving(arr.service);
    const there = new Set(await filesUnder(folder));
    if ((await filesUnder(now.path)).some((f) => there.has(f))) {
      throw new HttpError(409, "Ce dossier contient déjà des fichiers du même nom pour ce titre : Kino ne les remplace pas.");
    }
  }
  const item = await ask(arr.service, "GET", itemRoute(arr));
  await ask(arr.service, "PUT", `${itemRoute(arr)}?moveFiles=${now.files > 0}`, { ...item, rootFolderPath: root, path: folder });
  if (arr.added && arr.service === "sonarr") await settled("sonarr");
  // Looked at only once the files are all there, else those still on their way would count as missing.
  const seen = movesOver(arr.service).then(() => rescan(arr, { wait: true }));
  seen.catch((err) => console.error(`arr: ${arr.service}: ${err.message}`));
  await Promise.race([seen, new Promise((resolve) => setTimeout(resolve, RESCAN_WAIT_MS))]);
}

// ---------- Folders ----------

/** Whether this service may file something in a folder (the owner's are given to it only once they allowed it). */
export const canFile = (root) => access(root, constants.W_OK).then(() => true, () => false);

/** The disk of a folder: { free, total } in bytes. */
export async function diskOf(root) {
  const s = await statfs(root);
  return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
}

const DOWNLOADS = `${MEDIA}/Telechargements`;
export const TEMP_DIR = `${DOWNLOADS}/en-cours`;      // qBittorrent writes there first (link.mjs QBIT_CONF)
const BIN = `${DOWNLOADS}/Corbeille`;

/** Whether the downloads have a folder of their own (Administration › Options): filing one is then always a copy. */
export const ownDownloads = () => readFile("/proc/self/mountinfo", "utf8").then((m) => m.includes(` ${DOWNLOADS} `), () => false);
export const downloadsDisk = () => diskOf(DOWNLOADS).catch(() => diskOf(MEDIA));

/**
 * Makes one of the owner's folders known to Radarr / Sonarr. Their bin is turned on first, unless one is set: a file they
 * replace in the owner's collection is kept there for a week (their own setting), never erased at once.
 */
async function openRoot(service, root) {
  if (!isAdded(root)) return;
  const care = await ask(service, "GET", "/config/mediamanagement");
  if (!care.recycleBin) {
    await mkdir(BIN, { recursive: true });
    await chmod(BIN, 0o777);
    await ask(service, "PUT", `/config/mediamanagement/${care.id}`, { ...care, recycleBin: BIN });
  }
  await knowRoot(service, root);
}

/** Radarr / Sonarr knows this library folder, and may write in it. */
async function knowRoot(service, root) {
  const known = await ask(service, "GET", "/rootfolder");
  if (known.some((r) => trimSlash(r.path) === root)) return;
  await ask(service, "POST", "/rootfolder", { path: root }).catch((err) => {
    throw err.status === 502 ? new HttpError(409, `${NAMES[service]} n’a pas le droit d’écrire dans ce dossier : choisis-en un autre.`) : err;
  });
}

/** The folders of a new category, writable by Radarr and Sonarr, and known to them as library folders. */
export async function prepareRoots(roots) {
  for (const [kind, root] of Object.entries(roots)) {
    await mkdir(root, { recursive: true });
    await chmod(path.posix.dirname(root), 0o777);   // this service runs as root; Radarr and Sonarr do not
    await chmod(root, 0o777);
    const service = kind === "movie" ? "radarr" : "sonarr";
    const known = await ask(service, "GET", "/rootfolder");
    if (!known.some((r) => trimSlash(r.path) === root)) await ask(service, "POST", "/rootfolder", { path: root });
  }
}

/** The seasons of the series in Sonarr that the request covers. */
export async function seasonsOf(request, arr) {
  const series = await ask("sonarr", "GET", `/series/${arr.id}`);
  return seasonsWanted(request, (series.seasons || []).map((s) => s.seasonNumber));
}

/** The seasons Sonarr would file a series under, without adding it; null when it does not say (downloads turned off…). */
export async function seasonsKnown(tvdbId) {
  if (!tvdbId) return null;
  try {
    const call = await appClient("sonarr");
    const [series] = await call("GET", `/series/lookup?term=tvdb:${tvdbId}`, undefined, LOOKUP_TIMEOUT_MS);
    return series?.seasons || null;
  } catch {
    return null;
  }
}

/** Per-season episode counts from Sonarr for every season covered by the request. */
export async function seasonDetailsOf(request, arr) {
  const [wanted, episodes] = await Promise.all([seasonsOf(request, arr), ask("sonarr", "GET", `/episode?seriesId=${arr.id}`)]);
  return seasonCounts(episodes, wanted, Date.now());
}

/** A series not out yet: the date of its first episode ("" when unknown), else null (films: always null). */
export async function notAiredOf(arr) {
  if (arr.service !== "sonarr") return null;
  return notAiredYet(await ask("sonarr", "GET", `/series/${arr.id}`));
}

/** The releases the indexers offer (raw, ranked by sources.mjs): a film, or one season of a series. */
export function releasesFor(arr, season) {
  const route = arr.service === "radarr" ? `/release?movieId=${arr.id}` : `/release?seriesId=${arr.id}&seasonNumber=${season}`;
  return paceSearch(() => ask(arr.service, "GET", route, undefined, SEARCH_TIMEOUT_MS));
}

/** Active indexer cooldowns from Prowlarr and health warnings from Radarr / Sonarr. */
export async function indexerStatuses(service) {
  const [statuses, health] = await Promise.all([
    prowlarrClient().then((call) => call("GET", "/indexerstatus", undefined, 10_000)).catch(() => []),
    healthOf(service).catch(() => []),
  ]);
  return { statuses: Array.isArray(statuses) ? statuses : [], health: Array.isArray(health) ? health : [] };
}

/** Retests indexers in Prowlarr then Radarr / Sonarr to clear a temporary 429 cooldown immediately. */
export async function retestIndexers(service) {
  await prowlarrClient().then((call) => call("POST", "/indexer/testall", undefined, 30_000)).catch(() => {});
  await ask(service, "POST", "/indexer/testall", undefined, 30_000).catch(() => {});
}

/** Searches Prowlarr directly for a series title (TV category 5000) to surface multi-season / Intégrale packs. */
export async function searchProwlarrSeries(title) {
  const q = String(title || "").trim();
  if (!q) return [];
  const call = await prowlarrClient().catch(() => null);
  if (!call) return [];
  const route = `/search?query=${encodeURIComponent(q)}&categories=5000&type=search`;
  return paceSearch(() => call("GET", route, undefined, SEARCH_TIMEOUT_MS))
    .then((list) => (Array.isArray(list) ? list : []))
    .catch((err) => {
      console.error(`arr: prowlarr pack search: ${err.message}`);
      return [];
    });
}

/** Downloads a Prowlarr torrent (or magnet) and adds it to qBittorrent under Sonarr's category so Sonarr imports it. */
async function grabMultiSeasonPack(pack) {
  const category = APPS.sonarr.category;
  if (pack.downloadUrl) {
    try {
      let res = await fetch(pack.downloadUrl, { redirect: "manual", signal: AbortSignal.timeout(GRAB_TIMEOUT_MS) });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location") || "";
        if (loc.startsWith("magnet:")) {
          await qbitCall("/torrents/add", { urls: loc, category });
          return;
        }
        if (loc) res = await fetch(loc, { signal: AbortSignal.timeout(GRAB_TIMEOUT_MS) });
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = await res.arrayBuffer();
      if (!bytes.byteLength) throw new Error("empty torrent");
      await qbitUploadTorrent(bytes, category);
      return;
    } catch (err) {
      if (err.status === ALREADY) throw new HttpError(ALREADY, "Ce téléchargement est déjà dans la liste.");
      if (!pack.magnetUrl) {
        console.error(`arr: grab pack failed: ${err.message}`);
        throw new HttpError(502, "Impossible d’envoyer le pack multi-saisons à qBittorrent.");
      }
    }
  }
  if (pack.magnetUrl) {
    await qbitCall("/torrents/add", { urls: pack.magnetUrl, category });
    return;
  }
  throw new HttpError(409, "Ce pack n’a plus de lien de téléchargement : relance la recherche.");
}

async function monitorMovie(arr) {
  const movie = await ask("radarr", "GET", `/movie/${arr.id}`);
  if (!movie.monitored) await ask("radarr", "PUT", `/movie/${arr.id}`, { ...movie, monitored: true });
}

/** Monitors the series and the seasons asked; « all » also brings the future episodes. */
async function monitorSeries(request, arr, seasons) {
  const series = await ask("sonarr", "GET", `/series/${arr.id}`);
  const wanted = new Set(seasons);
  await ask("sonarr", "PUT", `/series/${arr.id}`, {
    ...series,
    monitored: true,
    monitorNewItems: request.seasons === "all" ? "all" : series.monitorNewItems || "none",
    seasons: series.seasons.map((s) => (wanted.has(s.seasonNumber) ? { ...s, monitored: true } : s)),
  });
  const episodes = await ask("sonarr", "GET", `/episode?seriesId=${arr.id}`);
  const ids = episodes.filter((e) => wanted.has(e.seasonNumber)).map((e) => e.id);
  if (ids.length) await ask("sonarr", "PUT", "/episode/monitor", { episodeIds: ids, monitored: true });
}

const RUNNING = new Set(["queued", "started"]);
const running = async (service, names) => (await ask(service, "GET", "/command")).some((c) => names.includes(c.name) && RUNNING.has(c.status));

const MOVES = ["MoveSeries", "BulkMoveSeries", "MoveMovie", "BulkMoveMovie"];
const MOVE_MAX_MS = 6 * 3_600_000;   // a whole series copied to a slow disk

/** Resolves once no file is being moved to another folder. */
async function movesOver(service) {
  const until = Date.now() + MOVE_MAX_MS;
  while (Date.now() < until && await running(service, MOVES)) await new Promise((resolve) => setTimeout(resolve, RESCAN_POLL_MS));
}

/** Refuses while files are being moved to another folder: they would look missing. */
async function notMoving(service) {
  if (await running(service, MOVES)) {
    throw new HttpError(409, "Des fichiers sont encore en train de changer de dossier : réessaie dans quelques minutes.");
  }
}

/** Waits (a minute at most) until a series just added has its episodes. */
async function settled(service) {
  const until = Date.now() + RESCAN_WAIT_MS;
  while (Date.now() < until && await running(service, ["RefreshSeries", "RescanSeries"])) await new Promise((resolve) => setTimeout(resolve, RESCAN_POLL_MS));
}

const RESCAN_WAIT_MS = 60_000;
const RESCAN_POLL_MS = 1_000;
const COMMAND_OVER = new Set(["completed", "failed", "aborted", "cancelled", "orphaned"]);

/**
 * Asks Radarr / Sonarr to look at the title's folder again, so files deleted by hand count as missing (they
 * only notice on their own every 12 hours). `wait`: until it is done (at most a minute), before a search.
 */
export async function rescan(arr, { wait = false } = {}) {
  const body = arr.service === "radarr" ? { name: "RescanMovie", movieId: arr.id } : { name: "RescanSeries", seriesId: arr.id };
  const command = await ask(arr.service, "POST", "/command", body);
  const until = Date.now() + RESCAN_WAIT_MS;
  while (wait && command?.id && Date.now() < until) {
    const now = await ask(arr.service, "GET", `/command/${command.id}`);
    if (COMMAND_OVER.has(now?.status)) return;
    await new Promise((resolve) => setTimeout(resolve, RESCAN_POLL_MS));
  }
}

/**
 * « Valider »: looks at what is really on disk, monitors the title, grabs each chosen pack and source,
 * and asks Radarr / Sonarr to search only what has no chosen pack or source.
 */
const grab = (service, pick) => ask(service, "POST", "/release", { guid: pick.guid, indexerId: pick.indexerId }, GRAB_TIMEOUT_MS);

export async function startDownload(request, arr, picks, chosenSeasons = null, packs = []) {
  await notMoving(arr.service);
  await rescan(arr, { wait: true });
  if (arr.service === "radarr") {
    await monitorMovie(arr);
    const missed = await startEach(picks, (pick) => grab("radarr", pick));
    if (!picks.length) await ask("radarr", "POST", "/command", { name: "MoviesSearch", movieIds: [arr.id] });
    return missed;
  }
  const allSeasons = await seasonsOf(request, arr);
  const seasons = Array.isArray(chosenSeasons) && chosenSeasons.length
    ? allSeasons.filter((n) => chosenSeasons.includes(n))
    : allSeasons;
  if (!seasons.length) return [];
  const activeSet = new Set(seasons);
  const activePacks = (Array.isArray(packs) ? packs : []).filter((p) => p.seasons.some((n) => activeSet.has(n)));
  const packedSeasons = new Set(activePacks.flatMap((p) => p.seasons));
  const activePicks = picks.filter((p) => (p.season === null || activeSet.has(p.season)) && !packedSeasons.has(p.season));
  await monitorSeries(request, arr, seasons);
  const missed = await startEach([...activePacks, ...activePicks], (x) => (x.seasons ? grabMultiSeasonPack(x) : grab("sonarr", x)));
  const handled = new Set([...packedSeasons, ...activePicks.map((p) => p.season)]);
  for (const season of seasons.filter((n) => !handled.has(n))) {
    await ask("sonarr", "POST", "/command", { name: "SeasonSearch", seriesId: arr.id, seasonNumber: season });
  }
  return missed;
}

/** Takes back out of Radarr / Sonarr a title Kino added only to look at its sources (a refusal). */
export async function removeTitle(arr) {
  if (!arr?.added) return;
  const route = arr.service === "radarr" ? `/movie/${arr.id}?deleteFiles=false` : `/series/${arr.id}?deleteFiles=false`;
  await ask(arr.service, "DELETE", route).catch(() => {});
}

// ---------- Follow-up ----------

const QUEUE_PAGE = 1000;

/** A queue line as followRequest needs it: sizes, and what went wrong if anything. */
function toQueued(record) {
  const warned = record.trackedDownloadStatus === "warning" || record.trackedDownloadStatus === "error";
  const message = record.errorMessage || record.statusMessages?.[0]?.messages?.[0] || record.statusMessages?.[0]?.title || "";
  return { size: Number(record.size) || 0, sizeleft: Number(record.sizeleft) || 0, problem: warned ? String(message) : "" };
}

/** The download queues of Radarr and Sonarr, read once per round. A program that does not answer gives []. */
export async function queues() {
  const read = (service) => ask(service, "GET", `/queue?pageSize=${QUEUE_PAGE}`).then((q) => q.records || []).catch(() => []);
  const [radarr, sonarr] = await Promise.all([read("radarr"), read("sonarr")]);
  return { radarr, sonarr };
}

/** { ready, total, queued } of one request: files present and expected, downloads under way. */
export async function snapshotOf(request, all) {
  const { arr } = request;
  if (arr.service === "radarr") {
    const movie = await ask("radarr", "GET", `/movie/${arr.id}`);
    const queued = all.radarr.filter((q) => q.movieId === arr.id).map(toQueued);
    return { ready: movie.hasFile ? 1 : 0, total: 1, queued, monitored: Boolean(movie.monitored) };
  }
  const series = await ask("sonarr", "GET", `/series/${arr.id}`);
  const wanted = new Set(seasonsWanted(request, (series.seasons || []).map((s) => s.seasonNumber)));
  const counted = (series.seasons || []).filter((s) => wanted.has(s.seasonNumber));
  const queued = all.sonarr.filter((q) => q.seriesId === arr.id && wanted.has(q.seasonNumber)).map(toQueued);
  return {
    ready: counted.reduce((n, s) => n + (s.statistics?.episodeFileCount || 0), 0),
    total: counted.reduce((n, s) => n + (s.statistics?.episodeCount || 0), 0),
    queued,
    monitored: Boolean(series.monitored),
  };
}

/** Radarr's or Sonarr's own list of problems [{ source, type, message }], or null when it does not answer. */
export async function healthOf(service) {
  try {
    const list = await ask(service, "GET", "/health", undefined, 10_000);
    return (Array.isArray(list) ? list : []).map((i) => ({
      source: String(i?.source ?? ""), type: String(i?.type ?? ""), message: String(i?.message ?? "").slice(0, 300),
    }));
  } catch {
    return null;
  }
}

/** Free bytes on the disk where downloads arrive. */
export const freeBytes = async () => (await downloadsDisk()).free;
