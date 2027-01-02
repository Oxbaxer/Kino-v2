// Tests of what follows a moved title (carry.mjs), on a fake server. node --test services/requests
import test from "node:test";
import assert from "node:assert/strict";
import { remember, restore, touched } from "./carry.mjs";

const SEEN = { Played: true, PlayCount: 1, PlaybackPositionTicks: 0, IsFavorite: false, Key: "x" };
const NONE = { Played: false, PlayCount: 0, PlaybackPositionTicks: 0, IsFavorite: false };

/** A series « old » in /a/S, then « new » in /b/S; two accounts; a list and a collection. */
function fake({ refuse } = {}) {
  const sent = [];
  const ep = (id, root, n, data) => ({ Id: id, Path: `${root}/S/Saison 01/${n}.mkv`, UserData: data });
  const server = async (route, method, body) => {
    if (method === "POST") { sent.push([route, body]); if (refuse && route.includes(refuse)) throw new Error("refused"); return null; }
    const me = route.includes("userId=u1") ? SEEN : NONE;
    if (route === "/Users") return [{ Id: "u1" }, { Id: "u2" }];
    if (route.includes("IncludeItemTypes=Playlist")) return { Items: [{ Id: "list" }] };
    if (route.includes("IncludeItemTypes=BoxSet")) return { Items: [{ Id: "set" }, { Id: "other" }] };
    if (route.startsWith("/Playlists/")) return { Items: [{ Id: "e2" }, { Id: "film" }] };
    if (route.includes("ParentId=set")) return { Items: [{ Id: "old" }] };
    if (route.includes("ParentId=other")) return { Items: [{ Id: "film" }] };
    if (route.includes("ParentId=old")) return { Items: [ep("e1", "/a", "E01", me), ep("e2", "/a", "E02", NONE)] };
    if (route.includes("ParentId=new")) return { Items: [ep("n1", "/b", "E01"), ep("n2", "/b", "E02")] };
    return { Items: [{ Id: route.includes("Ids=old") ? "old" : "new", UserData: NONE }] };
  };
  return { server, sent };
}
const OLD = { Id: "old", Type: "Series", Path: "/a/S" };
const NEW = { Id: "new", Type: "Series", Path: "/b/S" };

test("only what someone did is kept", () => {
  assert.equal(touched(NONE), null);
  assert.equal(touched(undefined), null);
  assert.deepEqual(touched(SEEN), { Played: true, PlayCount: 1, PlaybackPositionTicks: 0, IsFavorite: false });
});

test("what was watched, the lists and the collections follow the title", async () => {
  const { server, sent } = fake();
  const memory = await remember(server, OLD);
  assert.deepEqual(memory.users.map((u) => u.seen.length), [1, 0]);
  assert.equal(await restore(server, memory, NEW), 0);
  assert.deepEqual(sent.map(([route]) => route), ["/UserItems/n1/UserData?userId=u1", "/Playlists/list/Items?ids=n2&userId=u1", "/Collections/set/Items?ids=new"]);
});

test("one refusal does not stop the others", async () => {
  const { server, sent } = fake({ refuse: "UserData" });
  const log = console.error;
  console.error = () => {};
  assert.equal(await restore(server, await remember(server, OLD), NEW), 1);
  console.error = log;
  assert.equal(sent.length, 3);
});
