import test from "node:test";
import assert from "node:assert/strict";
import { addedRoots, defaultPlace, folderIn, homeOf, roomFor } from "./places.mjs";

const libraries = [
  { CollectionType: "movies", Locations: ["/dossiers/Film", "/media/Film"] },
  { CollectionType: "tvshows", Locations: ["/dossiers/serie/", "/media/serie"] },
  { CollectionType: "tvshows", Locations: ["/dossiers/Series"] },
  { CollectionType: "boxsets", Locations: ["/config/data/collections"] },
];
const roots = addedRoots(libraries, "tv");
const southPark = { kind: "tv", tmdbId: 2190, tvdbId: 75897 };
const items = [
  { Type: "Series", Path: "/media/serie/South Park", ProviderIds: { Tvdb: "75897" } },
  { Type: "Series", Path: "/dossiers/serie/South Park", ProviderIds: { Tvdb: "75897" } },
];

test("the folders offered are the owner's, of the right kind only", () => {
  assert.deepEqual(roots, ["/dossiers/serie", "/dossiers/Series"]);
  assert.deepEqual(addedRoots(libraries, "movie"), ["/dossiers/Film"]);
  assert.deepEqual(addedRoots(null, "movie"), []);
});

test("a series already in the collection is found there, by its identity", () => {
  assert.deepEqual(homeOf(southPark, items, roots), { root: "/dossiers/serie", folder: "/dossiers/serie/South Park" });
  assert.equal(homeOf({ ...southPark, tvdbId: 1, tmdbId: 1 }, items, roots), null);
  assert.equal(homeOf({ kind: "tv", tmdbId: 5, tvdbId: null }, [{ Type: "Series", Path: "/dossiers/serie/X", ProviderIds: {} }], roots), null);
});

test("by default: beside its other episodes, else the usual folder, else the category's own; never a closed one", () => {
  const main = "/media/serie";
  const home = homeOf(southPark, items, roots);
  assert.equal(defaultPlace({ main, open: roots, home, usual: "/dossiers/Series" }).root, "/dossiers/serie");
  assert.equal(defaultPlace({ main, open: roots, home: null, usual: "/dossiers/Series" }).root, "/dossiers/Series");
  assert.deepEqual(defaultPlace({ main, open: [], home, usual: "/dossiers/Series" }), { root: main, folder: null });
});

test("a title keeps its own folder name, unless it already has a folder there", () => {
  const home = homeOf(southPark, [{ ...items[1], Path: "/dossiers/serie/South Park [VF]" }], roots);
  assert.equal(folderIn("/dossiers/serie", home, "/media/serie/South Park"), "/dossiers/serie/South Park [VF]");
  assert.equal(folderIn("/dossiers/Series", home, "/media/serie/South Park/"), "/dossiers/Series/South Park");
});

test("a copy on the same disk counts twice, on another disk once on each", () => {
  const main = { free: 100, total: 500 };
  assert.deepEqual(roomFor(10, main, null), [{ free: 100, need: 10 }]);
  assert.deepEqual(roomFor(10, main, { ...main }), [{ free: 100, need: 20 }]);
  assert.deepEqual(roomFor(10, main, { free: 40, total: 900 }), [{ free: 100, need: 10 }, { free: 40, need: 10 }]);
});
