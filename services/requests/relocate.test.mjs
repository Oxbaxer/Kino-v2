// Tests of « Déplacer » (relocate.mjs): no server, no disk, no Radarr. node --test services/requests
import test from "node:test";
import assert from "node:assert/strict";
import { createRelocation, fromMain, mountsOf, realOf, shelvesOf } from "./relocate.mjs";

// The owner's computer: « Film » of the main folder is also given on its own, « Mes\040films » is on another disk.
const TEXT = [
  "1 0 0:50 / / rw - overlay overlay rw",
  "2 1 0:71 /Bibliotheque /media rw - 9p D: rw",
  "3 1 0:71 /Bibliotheque/Film /dossiers/Film rw - 9p D: rw",
  "4 1 0:71 /Bibliotheque/Manga/Films /dossiers/Films rw - 9p D: rw",
  "5 1 0:80 /Mes\\040films /dossiers/Autres rw - 9p E: rw",
  "6 2 0:70 /en-cours /media/Telechargements/en-cours rw - 9p C: rw",
].join("\n");
const mounts = mountsOf(TEXT);
const ID = "a".repeat(32);
const LIBRARIES = [
  { Name: "Films", CollectionType: "movies", Locations: ["/dossiers/Film"] },
  { Name: "Animés — Films", CollectionType: "movies", Locations: ["/dossiers/Films", "/dossiers/Autres/"] },
  { Name: "Séries", CollectionType: "tvshows", Locations: ["/media/serie"] },
];

/** A fake installation: what was asked of Radarr is in `done`. */
function setup({ path = "/dossiers/Film/Ponyo (2008)/ponyo.mkv", known = [], others = [], closed = [], ...more } = {}) {
  const done = [];
  let items = [{ Id: ID, Name: "Ponyo", Type: "Movie", Path: path, ProviderIds: { Tmdb: "12429" } }, ...others];
  const relocation = createRelocation({
    server: async (route, method) => {
      if (method === "DELETE") { done.push(["forget", route]); return null; }
      if (method === "POST") {
        done.push("scan");
        const moved = done.find((x) => x[0] === "move") || [0, 0, 0, "/x/Ponyo (2008)"];
        items = [...(more.emptied ? [items[0]] : []), { ...items[0], Id: "b".repeat(32), Path: `/dossiers/Films/${moved[3].split("/").pop()}/ponyo.mkv` }];
        return null;
      }
      if (route.startsWith("/Library")) return LIBRARIES;
      if (route === "/ScheduledTasks") return [{ Key: "RefreshLibrary", State: "Idle" }];
      if (route === "/Users") return [];
      return { Items: route.includes("Ids=") ? items.filter((i) => route.includes(i.Id)) : items };
    },
    mounts: async () => TEXT,
    isDir: async () => Boolean(more.still),
    canFile: async (p) => !closed.includes(p),
    diskOf: async () => ({ free: 100e9, total: 1e12 }),
    arr: {
      find: async (kind, same) => { const at = known.find(same); return at ? { service: "radarr", id: 7, size: 5e9 } : null; },
      adopt: async (kind, ids, folder) => { done.push(["adopt", ids.tmdbId, folder]); return { service: "radarr", id: 8, size: 5e9 }; },
      clash: async () => false,
      move: async (arr, from, to) => { done.push(["move", arr.id, from, to]); },
      ...more.arr,
    },
    minFreeGb: () => more.min ?? 50,
    onMoved: async ({ root }) => { done.push(["moved", root]); },
    wait: async () => {},
  });
  return { relocation, done };
}

test("the same folder is recognised under its two names", () => {
  assert.equal(realOf("/dossiers/Film/X", mounts), realOf("/media/Film/X/", mounts));
  assert.notEqual(realOf("/dossiers/Films/X", mounts), realOf("/media/Film/X", mounts));
  assert.equal(realOf("/dossiers/Autres/X", mounts), "0:80:/Mes films/X");
  assert.equal(fromMain("/dossiers/Films", mounts), "/media/Manga/Films");
  assert.equal(fromMain("/dossiers/Autres", mounts), "/dossiers/Autres", "another disk keeps its name");
});

test("the catalogues are the libraries of the same kind, each of their folders", () => {
  assert.deepEqual(shelvesOf(LIBRARIES, "movie").map((s) => [s.library, s.path, s.several]),
    [["Films", "/dossiers/Film", false], ["Animés — Films", "/dossiers/Films", true], ["Animés — Films", "/dossiers/Autres", true]]);
  assert.deepEqual(shelvesOf(LIBRARIES, "tv").map((s) => s.library), ["Séries"]);
});

test("the page is told where the title is and where it can go", async () => {
  const view = await setup({ closed: ["/dossiers/Autres"] }).relocation.view(ID);
  assert.equal(view.current, "Films");
  assert.deepEqual(view.shelves.map((s) => [s.path, s.open, s.freeGb]), [["/dossiers/Films", true, 100], ["/dossiers/Autres", false, null]]);
});

test("a film Radarr has is moved inside the main folder, then found again by the server", async () => {
  const { relocation, done } = setup({ known: ["/media/Film/Ponyo (2008)"] });
  assert.equal((await relocation.start(ID, "/dossiers/Films")).state, "waiting");
  await assert.rejects(relocation.start(ID, "/dossiers/Films"), /déjà en train/);
  await relocation.idle();
  assert.deepEqual(done, [["move", 7, "/media/Film/Ponyo (2008)", "/media/Manga/Films/Ponyo (2008)"], ["moved", "/media/Manga/Films"], "scan"]);
  assert.deepEqual(relocation.state(ID), { state: "done", title: "Ponyo", library: "Animés — Films", itemId: "b".repeat(32), error: null, partly: false });
});

test("a film Radarr does not have is given to it where it is, then moved", async () => {
  const { relocation, done } = setup();
  await relocation.start(ID, "/dossiers/Films");
  await relocation.idle();
  assert.deepEqual(done.slice(0, 2), [["adopt", 12429, "/media/Film/Ponyo (2008)"], ["move", 8, "/media/Film/Ponyo (2008)", "/media/Manga/Films/Ponyo (2008)"]]);
});

test("nothing is touched when the move would be wrong", async () => {
  const refused = async (options, to, message) => {
    const { relocation, done } = setup(options);
    await assert.rejects(relocation.start(ID, to), message);
    assert.deepEqual(done, []);
  };
  await refused({}, "/etc", /n’existe plus/);
  await refused({}, "/dossiers/Film", /n’existe plus/);
  await refused({ closed: ["/dossiers/Films"] }, "/dossiers/Films", /droit d’écrire/);
  await refused({ path: "/dossiers/Film/ponyo.mkv" }, "/dossiers/Films", /directement dans le dossier/);
  await refused({ others: [{ Id: "c", Type: "Movie", Path: "/media/Film/Ponyo (2008)/autre.mkv" }] }, "/dossiers/Films", /en contient d’autres/);
  await refused({ arr: { clash: async () => true } }, "/dossiers/Films", /du même nom/);
  await assert.rejects(setup().relocation.view("../x"), /inconnu/);
});

test("the last title of a catalogue does not stay listed there, unless its folder is still there", async () => {
  const gone = setup({ known: ["/media/Film/Ponyo (2008)"], emptied: true });
  await gone.relocation.start(ID, "/dossiers/Films");
  await gone.relocation.idle();
  assert.deepEqual(gone.done.at(-1), ["forget", `/Items/${ID}`]);
  const still = setup({ path: "/dossiers/Film/Ponyo (2008)", known: ["/media/Film/Ponyo (2008)"], emptied: true, still: true });
  await still.relocation.start(ID, "/dossiers/Films");
  await still.relocation.idle();
  assert.equal(still.done.at(-1), "scan");
});

test("another disk needs room, the same one does not", async () => {
  const full = setup({ known: ["/media/Film/Ponyo (2008)"], min: 98 });
  await full.relocation.start(ID, "/dossiers/Autres");
  await full.relocation.idle();
  assert.match(full.relocation.state(ID).error, /Pas assez de place/);
  assert.deepEqual(full.done, []);
  const same = setup({ known: ["/media/Film/Ponyo (2008)"], min: 98 });
  await same.relocation.start(ID, "/dossiers/Films");
  await same.relocation.idle();
  assert.equal(same.relocation.state(ID).state, "done");
});

test("a failure is told to the page, and the next move still runs", async () => {
  let broken = true;
  const { relocation } = setup({ known: ["/media/Film/Ponyo (2008)"], arr: { move: async () => { if (broken) throw new Error("secret detail"); } } });
  const log = console.error;
  console.error = () => {};
  await relocation.start(ID, "/dossiers/Films");
  await relocation.idle();
  assert.equal(relocation.state(ID).state, "failed");
  assert.doesNotMatch(relocation.state(ID).error, /secret/);
  console.error = log;
  broken = false;
  assert.equal((await relocation.start(ID, "/dossiers/Films")).state, "waiting");
});
