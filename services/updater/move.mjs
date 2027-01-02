// Kino updater, a folder moved to another disk from Administration › Médiathèques › Changer de disque: the main folder, one the owner
// added, or the downloads. Only the place on the computer changes: the programs see the same paths (/media, /dossiers/…), so
// libraries, what everyone has seen, requests, Radarr and Sonarr keep working. The copy itself: transfer.mjs; the job: folders.mjs.
import { MOVE, MOVE_CLEAN, SHARERS, alreadySeen, mayAdd, nameFor, partsOf, pathOf, shareIn, shareOf, sourceOf, tempHome, tempIn, within } from "./folders.mjs";
import { envLines } from "./options.mjs";

export const MAIN = "main";
export const DOWNLOADS = "downloads";
export const TEMP = "temp";                            // the files being downloaded, on a fast disk or back with the downloads
const ADDED = "folder:";                               // « folder:Films »: one the owner added, by its name

const inside = (system, path, parent) => within(system, partsOf(system, path) || [], partsOf(system, parent) || [""]);

/** A folder's path from the main one, '' when it is not inside (or is the main one itself). */
function inMain(system, given, path) {
  const [p, m] = [partsOf(system, path), given.main && partsOf(system, given.main)];
  return p && m && within(system, p, m) ? p.slice(m.length).join("/") : "";
}

/**
 * What can be moved: [{ what, path, name, with, seen }]. `with`: the added folder it is inside of, and follows; null when it moves alone.
 * `seen`: one inside the main folder follows it too, or goes alone; the programs also know it by that path. The page asks the libraries: one
 * that reads it there, and not under /dossiers, would lose it.
 */
export function unitsOf(system, given) {
  const main = given.main ? [{ what: MAIN, path: given.main, name: "" }] : [];
  const added = given.folders.map((f) => ({ what: ADDED + f.name, path: f.path, name: f.name }));
  const all = [...main, ...added];
  const holder = (u) => all.find((o) => o !== u && inside(system, u.path, o.path) && !(inside(system, o.path, u.path) && all.indexOf(o) > all.indexOf(u))
    && !(o.what === MAIN && inMain(system, given, u.path)));
  const share = shareOf(given);
  const seen = (u) => (u.what !== MAIN && inMain(system, given, u.path) ? { seen: `/media/${inMain(system, given, u.path)}` } : {});
  return [...all.map((u) => ({ ...u, with: holder(u)?.what || null, ...seen(u) })), ...(share ? [{ what: DOWNLOADS, path: share, name: "", with: null }, { what: TEMP, path: given.temp || tempHome(given), name: "", with: null, home: tempHome(given) }] : [])];
}

/**
 * Where something may go inside the folder chosen, best first: that folder when it has the same name already, else one of that name made by Kino, else
 * « Film (Kino) » when the owner has a « Film » there with files of theirs.
 */
export function placesIn(system, unit, chosen) {
  if (unit.what === DOWNLOADS) return [shareIn(pathOf(system, chosen))];
  if (unit.what === TEMP) {
    const path = pathOf(system, chosen);
    return [[unit.home, unit.home.replace(/\/en-cours$/, "")].some((h) => inside(system, path, h) && inside(system, h, path)) ? unit.home : tempIn(path)];
  }
  const name = nameFor(partsOf(system, unit.path), []).replace(/ \(Kino(?: \d)?\)$/, "");
  const inIt = [name, `${name} (Kino)`, `${name} (Kino 2)`, `${name} (Kino 3)`].map((n) => pathOf(system, [...chosen, n]));
  return chosen[chosen.length - 1] === name ? [pathOf(system, chosen), ...inIt] : inIt;
}

/** A path once the folder `from` is at `to`. */
function moved(system, path, from, to) {
  const [p, f] = [partsOf(system, path), partsOf(system, from)];
  return p && f && within(system, p, f) ? pathOf(system, [...partsOf(system, to), ...p.slice(f.length)]) : path;
}

/**
 * What moving `what` into the folder chosen (its parts) changes: { from, to, folders, share, main }, main: the .env line of the main folder, or
 * ""; n: the place tried (placesIn), undefined past the last; or { refused }: 'unknown' | 'follows' | 'place' (not a place for Kino) | 'same' | 'inside' (one in the other, or in a folder Kino reads).
 */
export function planMove(system, given, what, chosen, kinoDir, n = 0) {
  const unit = unitsOf(system, given).find((u) => u.what === what);
  if (!unit) return { refused: "unknown" };
  if (unit.with) return { refused: "follows" };
  if (!chosen?.length) return { refused: "place" };
  const places = placesIn(system, unit, chosen);
  if (n >= places.length) return { refused: "taken" };
  const [from, to] = [unit.path, places[n]];
  const goal = partsOf(system, to);
  if (!goal || !mayAdd(system, goal, kinoDir)) return { refused: "place" };
  if (inside(system, to, from) && inside(system, from, to)) return { refused: "same" };
  if (inside(system, to, from) || inside(system, from, to)) return { refused: "inside" };
  // Inside a folder of films, they would show twice; the downloads may be there, the server leaves them alone.
  const at = given.folders.find((f) => ADDED + f.name === what)?.at;
  const back = unit.home || (at && `${given.main}/${at}`);
  const home = back && inside(system, to, back) && inside(system, back, to);   // back where it came from
  if (what !== DOWNLOADS && !home && (alreadySeen(system, goal, given) || unitsOf(system, given).some((u) => inside(system, u.path, to)))) return { refused: "inside" };
  const follow = (path) => moved(system, path, from, to);
  const temp = given.temp || null;
  if (what === TEMP) return { from, to, folders: given.folders, share: given.share, temp: home ? null : to, main: "" };
  if (what === DOWNLOADS) return { from, to, folders: given.folders, share: to, temp, main: "" };
  return {
    from, to,
    folders: given.folders.map((f) => {
      if (ADDED + f.name !== what) return { ...f, path: follow(f.path) };
      const { at: _, ...rest } = f;
      const left = home ? "" : f.at || inMain(system, given, f.path);
      return { ...rest, path: to, ...(left ? { at: left } : {}) };
    }),
    share: given.share && follow(given.share),
    temp,
    main: what === MAIN ? envLines({ KINO_MEDIA: sourceOf(system, to) }) : "",
  };
}

/** The old folders (transfer.mjs RECORD) inside the one about to move, as paths from it: they stay behind. */
export const leftBehind = (system, from, old) => old.filter((o) => inside(system, o.path, from) && !inside(system, from, o.path))
  .map((o) => partsOf(system, o.path).slice(partsOf(system, from).length).join("/"));

/** Whether Kino uses this old folder again, or something inside it: nothing there may be erased then. (The old downloads may be inside the main one.) */
export const inUse = (system, given, path) => unitsOf(system, given).some((u) => inside(system, u.path, path));

/**
 * The programs of the downloads a move left stopped: it had stopped them for its last pass, then the computer was switched off or Docker froze.
 * Docker does not start again by itself what was stopped on purpose. run: the last job; containers: this Kino's (Docker's list). Returns their ids.
 */
export function leftStopped(run, containers) {
  if (run.state !== "failed" || run.target !== MOVE) return [];
  return containers.filter((c) => SHARERS.includes(c.Labels["com.docker.compose.service"]) && ["exited", "created"].includes(c.State)).map((c) => c.Id);
}

/** The container that erases an old folder: no network, no Docker. to: where its films are now; gone: it is no longer there, only forgotten. */
export function cleanSpec(plan, node, system, old, to, gone) {
  const bind = (path, Target, ReadOnly) => ({ Type: "bind", Source: sourceOf(system, path), Target, ReadOnly });
  return {
    Image: node,
    Entrypoint: ["node", "/app/transfer.mjs", "clean"],
    Cmd: [],
    Env: [`KINO_WHAT=${JSON.stringify({ what: old.what, from: old.path, to, gone })}`],
    Labels: { "kino.update": "1", "kino.version": MOVE_CLEAN, "kino.move": JSON.stringify({ what: old.what, from: old.path, to }) },
    NetworkDisabled: true,
    HostConfig: {
      NetworkMode: "none",
      Mounts: [{ Type: "bind", Source: `${plan.root}/services/updater`, Target: "/app" }, ...(gone ? [] : [bind(old.path, "/from", false), bind(to, "/to", true)])],
    },
  };
}
