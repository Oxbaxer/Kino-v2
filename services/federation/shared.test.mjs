// What is lent, with a made-up server that answers as Jellyfin 12.4 does: node --test services/federation
import { test } from "node:test";
import assert from "node:assert/strict";
import { createShared } from "./shared.mjs";

const id = (c) => c.repeat(32);
const FOLDERS = [
  { ItemId: id("a"), Name: "Films", CollectionType: "movies", Locations: ["/media/Films"] },
  { ItemId: id("b"), Name: "Privé", CollectionType: "movies", Locations: ["/media/Films/Prive/", "D:\\Prive"] },
  { ItemId: id("c"), Name: "Musique", CollectionType: "music", Locations: ["/media/Musique"] },
];
const PATHS = { [id("1")]: "/media/Films/Dune/Dune.mkv", [id("2")]: "/media/Films/Prive/x.mkv", [id("3")]: "/media/Films 2/x.mkv", [id("4")]: "D:\\Prive\\x.mkv", [id("5")]: "/media/Films", [id("6")]: undefined };
const server = (up = true) => createShared({
  kinoUrl: "http://kino", apiKey: () => "key",
  get: async (url) => {
    if (!up) throw new Error("off");
    const title = new URL(url).searchParams.get("ids");   // whatever else is asked: the server ignores it
    return Response.json(title ? { Items: title in PATHS ? [{ Id: title, Path: PATHS[title] }] : [] } : FOLDERS);
  },
});

test("a title is lent only when its own library is", async () => {
  const holds = (t, ...libs) => server().holds(id(t), libs.map(id));
  assert.equal(await holds("1", "a"), true);
  assert.equal(await holds("1", "b"), false);
  assert.equal(await holds("1"), false);
  assert.equal(await holds("2", "a"), false, "a library kept inside another is not lent with it");
  assert.equal(await holds("2", "b"), true);
  assert.equal(await holds("3", "a"), false, "« Films 2 » is not « Films »");
  assert.equal(await holds("4", "b"), true);
  for (const t of ["5", "6", "7"]) assert.equal(await holds(t, "a", "b"), false, t);
  assert.equal(await server().holds("../x", [id("a")]), false);
});

test("a server that does not answer lends nothing", async () => {
  assert.equal(await server(false).holds(id("1"), [id("a")]), false);
  assert.equal(await server(false).libraries(), null);
  assert.deepEqual((await server().libraries()).map((l) => l.name), ["Films", "Privé"]);
});
