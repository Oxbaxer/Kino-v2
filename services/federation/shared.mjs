// What this Kino lends: asks the server, with its key, which libraries there are and whether a title is in one of those chosen.
const TITLE = /^[0-9a-f]{32}$/;
const KINDS = new Set(["movies", "tvshows", "", "homevideos", "mixed"]);

const bare = (dir) => String(dir).replace(/[\\/]+$/, "");
/** Whether a file is below a folder, as the server writes both. */
const inside = (file, dir) => Boolean(bare(dir)) && file.startsWith(bare(dir)) && /[\\/]/.test(file[bare(dir).length] || "") && !/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(file);

export function createShared({ kinoUrl, apiKey, get = fetch }) {
  async function ask(path) {
    const key = apiKey();
    if (!key) return null;
    const res = await get(`${kinoUrl}${path}`, { headers: { Authorization: `MediaBrowser Token="${key}"` }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
    return res?.ok ? res.json().catch(() => null) : null;
  }
  return {
    /** The libraries that can be lent, or null when the server does not answer (or there is no key). */
    async libraries() {
      const list = await ask("/Library/VirtualFolders");
      return Array.isArray(list) ? list.filter((l) => TITLE.test(l.ItemId) && KINDS.has(l.CollectionType || "")).map((l) => ({ id: l.ItemId, name: String(l.Name) })) : null;
    },
    /**
     * Whether the title is in one of these libraries, asked each time: what was taken out is refused at once. Judged by where its file is:
     * the server ignores `parentId` when it is given `ids`, and without a user it does not say which library a title belongs to.
     */
    async holds(title, libraries) {
      if (!TITLE.test(title) || !libraries.length) return false;
      const [found, all] = await Promise.all([ask(`/Items?ids=${title}&fields=Path&enableTotalRecordCount=false`), ask("/Library/VirtualFolders")]);
      const item = found?.Items?.length === 1 ? found.Items[0] : null;
      if (item?.Id !== title || typeof item.Path !== "string" || !Array.isArray(all)) return false;
      // A library kept inside another's folder is a library of its own: the closest folder decides.
      const around = all.flatMap((l) => (l.Locations || []).filter((dir) => inside(item.Path, dir)).map((dir) => ({ id: l.ItemId, depth: bare(dir).length })));
      const closest = Math.max(0, ...around.map((a) => a.depth));
      return around.some((a) => a.depth === closest && libraries.includes(a.id));
    },
  };
}
