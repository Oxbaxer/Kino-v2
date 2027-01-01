// Tests of the copy to another disk: node --test services/updater
import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { LIST, MARK, clean, copyPass, listing } from "./transfer.mjs";

const DATE = new Date("2026-05-04T10:00:00Z");

async function put(root, files) {
  for (const [rel, text] of Object.entries(files)) {
    await fs.mkdir(dirname(join(root, rel)), { recursive: true });
    await fs.writeFile(join(root, rel), text);
    await fs.utimes(join(root, rel), DATE, DATE);
  }
}
const names = async (root) => (await listing(root)).files.map((f) => f.rel).sort();

async function setup(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "kino-move-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [from, to] = [join(dir, "from"), join(dir, "to")];
  await fs.mkdir(from); await fs.mkdir(to);
  await put(from, files);
  return { from, to, source: "C:/Films" };
}

test("everything is copied with its date, and the original stays", async (t) => {
  const s = await setup(t, { "Film/A (2001)/a.mkv": "aaaa", "Série/é.mkv": "bb", "vide.txt": "" });
  await fs.mkdir(join(s.from, "Vide"));
  const said = [];
  await copyPass({ ...s, say: (l) => said.push(l) });
  await copyPass({ ...s, last: true });
  assert.deepEqual(await names(s.to), await names(s.from));
  assert.equal(await fs.readFile(join(s.to, "Film/A (2001)/a.mkv"), "utf8"), "aaaa");
  assert.equal((await fs.stat(join(s.to, "Série/é.mkv"))).mtimeMs, DATE.getTime());
  assert.ok((await fs.stat(join(s.to, "Vide"))).isDirectory());
  assert.equal(said.at(-1), "KINO_PROGRESS 6 6");
});

test("two names of one file stay one file", async (t) => {
  const s = await setup(t, { "Telechargements/a.mkv": "x".repeat(1000) });
  await fs.mkdir(join(s.from, "Film"));
  await fs.link(join(s.from, "Telechargements/a.mkv"), join(s.from, "Film/a.mkv"));
  const said = [];
  await copyPass({ ...s, last: true, say: (l) => said.push(l) });
  const [a, b] = await Promise.all(["Telechargements/a.mkv", "Film/a.mkv"].map((f) => fs.stat(join(s.to, f), { bigint: true })));
  assert.equal(a.ino, b.ino);
  assert.equal(said.at(-1), "KINO_PROGRESS 1000 1000", "counted once");
});

test("the last pass takes what changed, came or left since; a file the owner put there stays", async (t) => {
  const s = await setup(t, { "a.mkv": "aaaa", "b.mkv": "bbbb", "c.mkv": "cccc" });
  await copyPass(s);
  await put(s.from, { "a.mkv": "aaaaaa", "d.mkv": "dd" });
  await fs.rm(join(s.from, "b.mkv"));
  await put(s.to, { "mine.txt": "owner" });
  await copyPass({ ...s, last: true });
  assert.deepEqual(await names(s.to), ["a.mkv", "c.mkv", "d.mkv", "mine.txt"]);
  assert.equal(await fs.readFile(join(s.to, "a.mkv"), "utf8"), "aaaaaa");
});

test("stopped halfway, it goes on without copying again what is there", async (t) => {
  const s = await setup(t, { "a.mkv": "aaaa", "b.mkv": "bbbb" });
  await copyPass(s);
  await fs.rm(join(s.to, "b.mkv"));
  await fs.writeFile(join(s.to, "b.mkv.kino-part"), "bb");
  const before = (await fs.stat(join(s.to, "a.mkv"))).ctimeMs;
  const said = [];
  await copyPass({ ...s, last: true, say: (l) => said.push(l) });
  assert.equal(said[1], "KINO_PROGRESS 4 8");
  assert.equal((await fs.stat(join(s.to, "a.mkv"))).ctimeMs, before);
  assert.deepEqual(await names(s.to), ["a.mkv", "b.mkv"]);
});

test("a folder that holds something else is refused, nothing in it changes", async (t) => {
  const s = await setup(t, { "a.mkv": "aaaa" });
  await put(s.to, { "a.mkv": "owner" });
  await assert.rejects(copyPass(s), { reason: "taken" });
  assert.equal(await fs.readFile(join(s.to, "a.mkv"), "utf8"), "owner");
  await fs.rm(join(s.to, "a.mkv"));
  await copyPass(s);
  await assert.rejects(copyPass({ ...s, source: "E:/Autre" }), { reason: "taken" }, "another folder's unfinished copy");
});

test("a file the owner put where one of ours goes is never overwritten", async (t) => {
  const s = await setup(t, { "a.mkv": "aaaa" });
  await copyPass(s);
  await put(s.from, { "b.mkv": "bbbb" });
  await put(s.to, { "b.mkv": "owner" });
  await assert.rejects(copyPass(s), { reason: "taken", file: "b.mkv" });
  assert.equal(await fs.readFile(join(s.to, "b.mkv"), "utf8"), "owner");
});

test("an old copy left inside is not taken along", async (t) => {
  const s = await setup(t, { "Film/a.mkv": "aaaa", "Telechargements/b.mkv": "bbbb" });
  await copyPass({ ...s, skip: ["Telechargements"], last: true });
  assert.deepEqual(await names(s.to), ["Film/a.mkv"]);
});

test("the old copy is erased, except what changed or is no longer in the new place", async (t) => {
  const s = await setup(t, { "Film/a.mkv": "aaaa", "b.mkv": "bbbb", "c.mkv": "cccc" });
  await copyPass({ ...s, last: true });
  await fs.rm(join(s.to, MARK));
  await put(s.from, { "b.mkv": "changed", "new.mkv": "new" });
  await fs.rm(join(s.to, "c.mkv"));
  assert.equal(await clean(s), 2);
  assert.deepEqual(await names(s.from), ["b.mkv", "c.mkv", "new.mkv"]);
  assert.equal(await fs.stat(join(s.from, "Film")).catch(() => null), null);
  assert.equal(await fs.stat(join(s.from, LIST)).catch(() => null), null);
  assert.deepEqual(await names(s.to), ["Film/a.mkv", "b.mkv"]);
  assert.equal(await clean(s), 0, "no list, nothing is touched");
  assert.deepEqual(await names(s.from), ["b.mkv", "c.mkv", "new.mkv"]);
});
