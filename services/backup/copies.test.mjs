// Tests of the copies kept on another disk (copies.mjs), on real folders. node --test services/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCopier, onlyThere, shownFolder, toCopy } from "./copies.mjs";

const zipsIn = (dir) => readdirSync(dir).filter((n) => !n.startsWith(".")).sort();
function setup() {
  const root = mkdtempSync(join(tmpdir(), "kino-copies-"));
  const [here, there] = ["here", "there"].map((n) => { mkdirSync(join(root, n)); return join(root, n); });
  const add = (dir, name, text = name) => { writeFileSync(join(dir, name), text); utimesSync(join(dir, name), 1e9, 1e9); };
  return { here, there, add, open: (source = "/run/desktop/mnt/host/e/Kino-Sauvegardes") => createCopier({ source, here, there, file: join(root, "copies.json") }) };
}

test("a backup still being written waits; one cut short is copied again", () => {
  const now = 1e12;
  const here = [{ name: "a.zip", size: 5, at: now - 1000 }, { name: "b.zip", size: 5, at: 0 }, { name: "c.zip", size: 5, at: 0 }];
  assert.deepEqual(toCopy(here, [{ name: "b.zip", size: 2, at: 0 }, { name: "c.zip", size: 5, at: 0 }], { now }), ["b.zip"]);
  assert.deepEqual(toCopy(here, [], { now, all: true }), ["a.zip", "b.zip", "c.zip"]);
  assert.deepEqual(onlyThere(here, [{ name: "x.zip", at: 1 }, { name: "a.zip", at: 2 }, { name: "y.zip", at: 3 }]).map((f) => f.name), ["y.zip", "x.zip"]);
  assert.equal(shownFolder("/run/desktop/mnt/host/e/Mes copies"), "E:/Mes copies");
  assert.equal(shownFolder("/volume1/copies"), "/volume1/copies");
});

test("every backup is copied; only those Kino removed leave, the owner's files stay", async () => {
  const { here, there, add, open } = setup();
  add(here, "a.zip"); add(here, "b.zip"); add(there, "mine.zip"); add(there, "photo.jpg");
  const copier = open();
  await copier.sync();
  assert.deepEqual(zipsIn(there), ["a.zip", "b.zip", "mine.zip", "photo.jpg"]);
  unlinkSync(join(here, "a.zip"));
  await copier.drop(["a.zip", "../b.zip"]);
  await copier.sync();
  assert.deepEqual(zipsIn(there), ["b.zip", "mine.zip", "photo.jpg"]);
  const view = await copier.view();
  assert.deepEqual([view.path, view.count, view.error, view.elsewhere.map((f) => f.name)], ["E:/Kino-Sauvegardes", 2, null, ["mine.zip"]]);
});

test("a disk that is not there is said, and nothing is written in its place", async () => {
  const { here, there, add, open } = setup();
  add(here, "a.zip");
  await open().sync();
  for (const n of readdirSync(there)) unlinkSync(join(there, n));   // unplugged: Docker shows an empty folder
  const later = open();                                              // and the service started again
  await later.sync();
  assert.deepEqual(readdirSync(there), []);
  assert.match((await later.view()).error, /pas branché/);
  await later.sync({ accept: true });
  assert.deepEqual(zipsIn(there), ["a.zip"]);
  assert.equal((await later.view()).error, null);
  await open("/volume1/other").sync();
  assert.equal((await open("/volume1/other").view()).error, null, "another folder is marked by itself");
});

test("a new Kino takes back a copy, and nothing else", async () => {
  const { here, there, add, open } = setup();
  add(there, "old.zip", "content");
  rmdirSync(here);   // never made a backup
  const copier = open();
  await copier.sync();
  await copier.bring("old.zip");
  assert.equal(readFileSync(join(here, "old.zip"), "utf8"), "content");
  for (const bad of ["old.zip", "none.zip", "../x.zip", null]) await assert.rejects(copier.bring(bad), { status: 404 });
  assert.deepEqual(await open("").view(), { path: null });
  await open("").sync();
});
