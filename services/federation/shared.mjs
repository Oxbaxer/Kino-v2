// What this Kino lends: asks the server, with its key, which libraries there are, what they hold, and whether a title is in one of those chosen.
import { withoutKey } from "./streams.mjs";
import { describe } from "./titles.mjs";

const TITLE = /^[0-9a-f]{32}$/;
const KINDS = new Set(["movies", "tvshows", "", "homevideos", "mixed"]);
const AT_A_TIME = 200;
const PICTURE_MAX = 250_000;
const PICTURES = { poster: "Primary?maxWidth=400&quality=80&format=Webp", back: "Backdrop/0?maxWidth=1280&quality=70&format=Webp" };

const bare = (dir) => String(dir).replace(/[\\/]+$/, "");
/** Whether a file is below a folder, as the server writes both. */
const inside = (file, dir) => Boolean(bare(dir)) && file.startsWith(bare(dir)) && /[\\/]/.test(file[bare(dir).length] || "") && !/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(file);

/** The libraries a file belongs to. One kept inside another's folder is a library of its own: the closest folder decides. */
function librariesOf(path, all) {
  if (typeof path !== "string") return [];
  const around = all.flatMap((l) => (l.Locations || []).filter((dir) => inside(path, dir)).map((dir) => ({ id: l.ItemId, depth: bare(dir).length })));
  const closest = Math.max(0, ...around.map((a) => a.depth));
  return around.filter((a) => a.depth === closest).map((a) => a.id);
}

/** What kind of picture these bytes are, whatever they claim to be; "" for anything else. */
export function pictureType(bytes) {
  if (bytes.length > 12 && bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return bytes.length > 8 && bytes.readUInt32BE(0) === 0x89504e47 ? "image/png" : "";
}

export function createShared({ kinoUrl, apiKey, get = fetch, now = Date.now }) {
  /** Who we are for our server. `device`: one for each film lent, so that its conversion can be stopped alone. */
  const pass = (device) => `MediaBrowser ${device ? `Client="Kino", Device="Federation", DeviceId="${device}", Version="1", ` : ""}Token="${apiKey()}"`;
  async function call(path, { ms = 10_000, device = "", method = "GET", body } = {}) {
    if (!apiKey()) return null;
    return get(`${kinoUrl}${path}`, {
      method, headers: { Authorization: pass(device), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(ms),
    }).catch(() => null);
  }
  async function ask(path, ms) {
    const res = await call(path, { ms });
    return res?.ok ? res.json().catch(() => null) : null;
  }
  const folders = async () => { const list = await ask("/Library/VirtualFolders"); return Array.isArray(list) ? list : null; };

  let known = { id: "", until: 0 };
  /** An administrator who may play: our server wants a name to prepare a film. */
  async function owner() {
    if (known.until > now()) return known.id;
    const list = await ask("/Users");
    const id = Array.isArray(list) && list.find((u) => u.Policy?.IsAdministrator && !u.Policy.IsDisabled && u.Policy.EnableMediaPlayback !== false)?.Id;
    if (id) known = { id, until: now() + 600_000 };
    return id || "";
  }

  /** Every item of these kinds, by pages; null when one page is missing: half a list would look like titles taken away. */
  async function all(types, fields) {
    const found = new Map();
    for (let start = 0; ;) {
      const page = await ask(`/Items?Recursive=true&IncludeItemTypes=${types}&Fields=${fields}&SortBy=DateCreated,SortName&SortOrder=Ascending&StartIndex=${start}&Limit=${AT_A_TIME}`, 60_000);
      if (!Array.isArray(page?.Items)) return null;
      for (const item of page.Items) found.set(item.Id, item);
      start += page.Items.length;
      if (!page.Items.length || start >= page.TotalRecordCount) return [...found.values()];
    }
  }

  return {
    /** The libraries that can be lent, or null when the server does not answer (or there is no key). */
    async libraries() {
      const list = await folders();
      return list && list.filter((l) => TITLE.test(l.ItemId) && KINDS.has(l.CollectionType || "")).map((l) => ({ id: l.ItemId, name: String(l.Name) }));
    },
    /**
     * Whether the title is in one of these libraries, asked each time: what was taken out is refused at once. Judged by where its file is:
     * the server ignores `parentId` when it is given `ids`, and without a user it does not say which library a title belongs to.
     */
    async holds(title, libraries) {
      if (!TITLE.test(title) || !libraries.length) return false;
      const [found, list] = await Promise.all([ask(`/Items?ids=${title}&fields=Path&enableTotalRecordCount=false`), folders()]);
      const item = found?.Items?.length === 1 ? found.Items[0] : null;
      return item?.Id === title && Boolean(list) && librariesOf(item.Path, list).some((l) => libraries.includes(l));
    },
    /** A short answer that changes when something of the library did, so that the whole list is not read every ten minutes. */
    async stamp(since) {
      const types = "IncludeItemTypes=Movie,Series,Episode&Recursive=true&Limit=1";
      const [list, whole, late] = await Promise.all([folders(), ask(`/Items?${types}`), ask(`/Items?${types}&minDateLastSaved=${new Date(since).toISOString()}`)]);
      if (!list || !Number.isInteger(whole?.TotalRecordCount) || !Number.isInteger(late?.TotalRecordCount)) return null;
      return { text: JSON.stringify([whole.TotalRecordCount, list.map((l) => [l.ItemId, l.Locations])]), late: late.TotalRecordCount > 0 };
    },
    /** Everything this Kino holds, [{ lib, title }], or null when the server did not say it all. */
    async scan() {
      const list = await folders();
      if (!list) return null;
      const titles = await all("Movie,Series", "Path,Overview,OriginalTitle,Genres,People,MediaSources,ProviderIds,DateCreated");
      const episodes = titles && await all("Episode", "Path");
      if (!episodes) return null;
      const bySeries = new Map();
      for (const e of episodes) {
        const lib = librariesOf(e.Path, list)[0];
        if (!lib) continue;
        const key = `${e.SeriesId} ${lib}`;
        if (!bySeries.has(key)) bySeries.set(key, []);
        bySeries.get(key).push(e);
      }
      return titles.flatMap((item) => {
        const lib = librariesOf(item.Path, list)[0];
        const title = lib && describe(item, item.Type === "Series" ? bySeries.get(`${item.Id} ${lib}`) : []);
        return title ? [{ lib, title }] : [];
      });
    },
    /** The poster or the background of a title, small; null when there is none. */
    async picture(title, what) {
      if (!TITLE.test(title) || !Object.hasOwn(PICTURES, what)) return null;
      const res = await get(`${kinoUrl}/Items/${title}/Images/${PICTURES[what]}`, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
      if (!res?.ok) return null;
      const bytes = Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
      return bytes.length <= PICTURE_MAX && pictureType(bytes) ? bytes : null;
    },
    // ---------- Playing (lend.mjs). undefined: our server does not answer; null: not for them ----------

    pass,
    /** What is really played for a title that is lent: itself, or one episode [season, number] of a series. */
    async toPlay(title, libraries, episode) {
      if (!TITLE.test(title) || !libraries.length) return null;
      const [found, list] = await Promise.all([ask(`/Items?ids=${title}&fields=Path&enableTotalRecordCount=false`), folders()]);
      if (!found || !list) return undefined;
      const lent = (i) => librariesOf(i.Path, list).some((l) => libraries.includes(l));
      const item = found.Items?.length === 1 && found.Items[0].Id === title ? found.Items[0] : null;
      if (!item || !lent(item)) return null;
      if (item.Type === "Movie") return { id: item.Id, name: String(item.Name) };
      if (item.Type !== "Series" || !episode?.every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
      const all = await ask(`/Items?ParentId=${title}&Recursive=true&IncludeItemTypes=Episode&Fields=Path`, 30_000);
      if (!all) return undefined;
      const [season, number] = episode;
      const one = (all.Items || []).find((e) => (e.ParentIndexNumber ?? 1) === season && (e.IndexNumber ?? 0) === number && e.LocationType !== "Virtual" && lent(e));
      return one ? { id: one.Id, name: String(item.Name), episode: [season, number] } : null;
    },
    /** Asks our server how this screen can play it. Nothing is noted as seen: no one of this home is watching. */
    async prepare(id, libraries, { device, profile, rate, audio, subs, at }) {
      const user = await owner();
      if (!user) return undefined;
      const body = {
        UserId: user, MediaSourceId: id, StartTimeTicks: at * 10_000_000, MaxStreamingBitrate: rate, DeviceProfile: profile, EnableDirectPlay: true, EnableDirectStream: true, EnableTranscoding: true,
        AllowVideoStreamCopy: true, AllowAudioStreamCopy: true, AutoOpenLiveStream: false, AlwaysBurnInSubtitleWhenTranscoding: false,
        ...(audio >= 0 ? { AudioStreamIndex: audio } : {}), ...(subs === undefined ? {} : { SubtitleStreamIndex: subs }),
      };
      const [answer, item, segments, list] = await Promise.all([
        call(`/Items/${id}/PlaybackInfo?userId=${user}`, { ms: 20_000, device, method: "POST", body }), ask(`/Items?ids=${id}&fields=Chapters`), ask(`/MediaSegments/${id}`), folders(),
      ]);
      const info = answer?.ok ? await answer.json().catch(() => null) : null;
      if (!info || !list) return undefined;
      const source = info.MediaSources?.[0] || null;
      // Another version of the same film may be in a library that is not lent.
      if (source && !librariesOf(source.Path, list).some((l) => libraries.includes(l))) return null;
      return { source, session: String(info.PlaySessionId || ""), item: item?.Items?.[0] || null, segments: segments?.Items || [] };
    },
    /** A list of pieces, as our server writes it; "" when it does not. */
    async playlist(path, device) {
      if (!/^\/videos\/[0-9a-f-]{32,36}\/(?:master|main)\.m3u8\?/i.test(path)) return "";
      const [where, query] = path.split("?");
      const res = await call(`${where}?${withoutKey(query)}`, { ms: 30_000, device });
      return res?.ok ? res.text().catch(() => "") : "";
    },
    async stopConversion(device, session) {
      await call(`/Videos/ActiveEncodings?${new URLSearchParams({ deviceId: device, playSessionId: session })}`, { method: "DELETE", device });
    },

    // ---------- A title of the others that we now have: where each person was goes to our server ----------

    async episodesOf(series) { return (await ask(`/Items?ParentId=${series}&Recursive=true&IncludeItemTypes=Episode`, 30_000))?.Items || null; },
    /** Written only where that person has nothing yet. False when it could not be done: tried again later. */
    async handOver(user, item, { at, done }) {
      const where = `/UserItems/${item}/UserData?userId=${user}`;
      const known = await ask(where);
      if (!known) return false;
      if (known.Played || known.PlaybackPositionTicks > 0) return true;
      return Boolean((await call(where, { method: "POST", body: done ? { Played: true } : { PlaybackPositionTicks: at * 10_000_000 } }))?.ok);
    },

    /** The accounts of this Kino, for the administrator who opens the federation to them. */
    async people() {
      const list = await ask("/Users");
      return Array.isArray(list) ? list.filter((u) => !u.Policy?.IsDisabled).map((u) => ({ id: String(u.Id), name: String(u.Name), admin: Boolean(u.Policy?.IsAdministrator) })) : null;
    },
  };
}
