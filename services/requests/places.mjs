// Kino requests: where a download is filed (docs/contrats/requests-contract.md, Folders). By default the folder of its
// category, inside Kino's main folder (/media); the administrator may choose one of their own folders instead, those added in
// Administration › Médiathèques (/dossiers/…) and used by a library of that kind. Never a free path: only what is listed here.
// Pure: read by server.mjs and places.test.mjs. No I/O here.
const ADDED = "/dossiers/";
const LIBRARY_KIND = { movies: "movie", tvshows: "tv" };

export const trimSlash = (p) => String(p || "").replace(/\/+$/, "");
export const isAdded = (p) => String(p || "").startsWith(ADDED);
const inside = (path, root) => path === root || path.startsWith(`${root}/`);

/** The owner's folders the libraries of a kind use, from /Library/VirtualFolders. */
export function addedRoots(libraries, kind) {
  const all = (libraries || []).filter((l) => LIBRARY_KIND[l.CollectionType] === kind).flatMap((l) => l.Locations || []);
  return [...new Set(all.map(trimSlash))].filter(isAdded);
}

/** The folder a series already has in the owner's folders: { root, folder }, or null. items: the server's, with Path and ProviderIds. */
export function homeOf(request, items, roots) {
  if (request.kind !== "tv") return null;
  const same = (i) => i.Type === "Series" && ((request.tvdbId && Number(i.ProviderIds?.Tvdb) === Number(request.tvdbId))
    || (request.tmdbId && Number(i.ProviderIds?.Tmdb) === Number(request.tmdbId)));
  for (const item of (items || []).filter(same)) {
    const folder = trimSlash(item.Path);
    const root = roots.find((r) => folder !== r && inside(folder, r));
    if (root) return { root, folder };
  }
  return null;
}

/** The key under which the last folder chosen for a category is remembered. */
export const usualKey = (categoryId, kind) => `${categoryId}:${kind}`;

/** Where a title goes when nothing was chosen: beside its other episodes, else the usual folder of its category, else the category's own. */
export function defaultPlace({ main, open, home, usual }) {
  if (home && open.includes(home.root)) return home;
  return { root: usual && open.includes(usual) ? usual : main, folder: null };
}

/** The folder of a title inside a root: the one it already has there, else its own name. */
export function folderIn(root, home, currentPath) {
  return home?.root === root ? home.folder : `${root}/${trimSlash(currentPath).split("/").pop()}`;
}

/**
 * Whether a download fits. Copied from the downloads' folder to its own while it is still shared, it takes twice the room on the
 * same disk. downloads, copied: { free, total } of each disk (copied null: filed without a copy, both in the main folder).
 */
export function roomFor(need, downloads, copied) {
  if (!copied) return [{ free: downloads.free, need }];
  const sameDisk = copied.free === downloads.free && copied.total === downloads.total;
  return sameDisk ? [{ free: downloads.free, need: need * 2 }] : [{ free: downloads.free, need }, { free: copied.free, need }];
}
