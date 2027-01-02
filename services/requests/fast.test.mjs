// Tests of the fast disk for the files being downloaded: node --test services/requests
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fastFreeGb, inFast, isOwn, keepRoom, tooBig, usedBy } from "./fast.mjs";

const GB = 1e9;
const DIR = "/media/Telechargements/en-cours";
const MOUNTS = `1 2 0:1 / /media rw - 9p D rw\n3 1 0:2 /Kino-En-cours ${DIR} rw - 9p C rw`;
const torrent = (hash, size, extra = {}) => ({ hash, name: hash, category: "radarr", size: size * GB, used: 0, progress: 0.1, state: "downloading", download_path: DIR, content_path: "/nowhere/x", ...extra });
const ids = (list) => list.map((t) => t.hash);

test("only a folder with a disk of its own counts", () => {
  assert.equal(isOwn(DIR, MOUNTS), true);
  assert.equal(isOwn(DIR, MOUNTS.split("\n")[0]), false);
});

test("only Kino's downloads under way in that folder are looked at", () => {
  const list = [torrent("a", 1), torrent("done", 1, { progress: 1 }), torrent("mine", 1, { category: "" }), torrent("away", 1, { download_path: "/media/Telechargements" }), torrent("unknown", 1, { state: "metaDL" })];
  assert.deepEqual(ids(inFast(list, DIR)), ["a"]);
});

test("what does not fit goes straight to the big disk, and room is always left", () => {
  assert.deepEqual(ids(tooBig([torrent("a", 30), torrent("b", 60)], 100 * GB, 20 * GB)), ["b"]);
  assert.deepEqual(ids(tooBig([torrent("a", 30), torrent("b", 50)], 100 * GB, 20 * GB)), []);
  assert.deepEqual(ids(tooBig([torrent("a", 60, { used: 55 * GB })], 26 * GB, 20 * GB)), [], "what it already takes is not asked twice");
  assert.deepEqual(ids(tooBig([torrent("paused", 10, { state: "stoppedDL" }), torrent("on", 75)], 100 * GB, 20 * GB)), ["paused"], "one under way comes before one in pause");
  assert.deepEqual(ids(tooBig([torrent("full", 5, { used: 5 * GB })], 1 * GB, 20 * GB)), [], "nothing left to write: it stays");
});

test("a file takes the room it really uses", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kino-fast-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "a.mkv"), Buffer.alloc(1e6, 1));
  assert.ok(await usedBy(dir) >= 1e6);
  assert.equal(await usedBy(join(dir, "none")), 0);
});

test("qBittorrent is told only about those that do not fit, and never without a fast disk", async () => {
  const calls = [];
  const qbit = async (route, form) => { calls.push([route, form]); return route === "/torrents/info" ? [torrent("a", 10), torrent("b", 90)] : "Ok."; };
  assert.deepEqual(await keepRoom({ qbit, dir: DIR, mountinfo: async () => MOUNTS, freeOf: async () => 100 * GB }), ["b"]);
  assert.deepEqual(calls.slice(1), [["/torrents/setDownloadPath", { id: "b", path: "" }]]);
  calls.length = 0;
  assert.deepEqual(await keepRoom({ qbit, dir: DIR, mountinfo: async () => MOUNTS.split("\n")[0], freeOf: async () => 0 }), []);
  assert.deepEqual(calls, []);
});

test("the room left is told only when there is a fast disk", async () => {
  const freeOf = async () => 335.9 * GB;
  assert.equal(await fastFreeGb(DIR, { mountinfo: async () => MOUNTS, freeOf }), 335);
  assert.equal(await fastFreeGb(DIR, { mountinfo: async () => MOUNTS.split("\n")[0], freeOf }), null);
});
