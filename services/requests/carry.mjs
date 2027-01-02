// Kino requests: what everyone did with a title follows it to its new catalogue (relocate.mjs). For the server, a moved title is a
// new one: without this it would leave « Ma liste », the other lists and the collections, and could lose what was watched.
// server(route, method, body): the server's API, with Kino's key. Tested in carry.test.mjs.
import path from "node:path";
import { trimSlash } from "./places.mjs";

const KEPT = ["Played", "PlayCount", "PlaybackPositionTicks", "IsFavorite", "LastPlayedDate", "Likes", "Rating"];
const q = encodeURIComponent;
const list = (answer) => answer?.Items || [];

/** What a user did with an item, or null when they never touched it. */
export function touched(data) {
  if (!data || !(data.Played || data.PlayCount || data.PlaybackPositionTicks || data.IsFavorite || typeof data.Likes === "boolean")) return null;
  return Object.fromEntries(KEPT.filter((k) => data[k] !== undefined && data[k] !== null).map((k) => [k, data[k]]));
}

/** The title and, for a series, its episodes: [{ id, name, data }], name: its place in the title's folder, the same after the move. */
async function parts(server, item, userId) {
  const user = userId ? `&userId=${q(userId)}` : "";
  const [own] = list(await server(`/Items?Ids=${q(item.Id)}&Fields=Path&EnableImages=false${user}`));
  const episodes = item.Type === "Series"
    ? list(await server(`/Items?ParentId=${q(item.Id)}&Recursive=true&IncludeItemTypes=Episode&Fields=Path&EnableImages=false${user}`)) : [];
  const root = `${trimSlash(item.Path)}/`;
  return [...(own ? [{ id: own.Id, name: "", data: own.UserData }] : []),
    ...episodes.filter((e) => e.Path?.startsWith(root)).map((e) => ({ id: e.Id, name: path.posix.relative(root, e.Path), data: e.UserData }))];
}

/** Everything to put back: { users: [{ id, seen: [[name, data]] }], playlists: [{ id, userId, names }], collections: [id] }. */
export async function remember(server, item) {
  const users = [];
  const playlists = new Map();
  const collections = new Set();
  for (const { Id: userId } of await server("/Users") || []) {
    const mine = await parts(server, item, userId);
    const nameOf = new Map(mine.map((p) => [p.id, p.name]));
    users.push({ id: userId, seen: mine.map((p) => [p.name, touched(p.data)]).filter(([, d]) => d) });
    for (const p of list(await server(`/Items?Recursive=true&IncludeItemTypes=Playlist&userId=${q(userId)}`))) {
      if (playlists.has(p.Id)) continue;
      const names = list(await server(`/Playlists/${q(p.Id)}/Items?userId=${q(userId)}`)).filter((i) => nameOf.has(i.Id)).map((i) => nameOf.get(i.Id));
      if (names.length) playlists.set(p.Id, { id: p.Id, userId, names });
    }
    for (const c of list(await server(`/Items?Recursive=true&IncludeItemTypes=BoxSet&userId=${q(userId)}`))) {
      if (collections.has(c.Id)) continue;
      if (list(await server(`/Items?ParentId=${q(c.Id)}&userId=${q(userId)}`)).some((i) => i.Id === item.Id)) collections.add(c.Id);
    }
  }
  return { users, playlists: [...playlists.values()], collections: [...collections] };
}

/** Puts everything back on the title at its new place. Each thing on its own: one refusal does not stop the others. Returns how many failed. */
export async function restore(server, memory, item) {
  const now = new Map((await parts(server, item)).map((p) => [p.name, p.id]));
  const jobs = [
    ...memory.users.flatMap((u) => u.seen.filter(([name]) => now.has(name))
      .map(([name, data]) => () => server(`/UserItems/${q(now.get(name))}/UserData?userId=${q(u.id)}`, "POST", data))),
    ...memory.playlists.map((p) => async () => {
      const there = new Set(list(await server(`/Playlists/${q(p.id)}/Items?userId=${q(p.userId)}`)).map((i) => i.Id));
      const ids = p.names.map((name) => now.get(name)).filter((id) => id && !there.has(id));
      if (ids.length) await server(`/Playlists/${q(p.id)}/Items?ids=${ids.map(q).join(",")}&userId=${q(p.userId)}`, "POST");
    }),
    ...memory.collections.map((id) => () => server(`/Collections/${q(id)}/Items?ids=${q(item.Id)}`, "POST")),
  ];
  let failed = 0;
  for (const job of jobs) {
    await job().catch((err) => { failed += 1; console.error(`carry: ${err.message}`); });
  }
  return failed;
}
