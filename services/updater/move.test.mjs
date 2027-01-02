// Tests of what a folder going to another disk changes: node --test services/updater
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSpec, inUse, leftBehind, leftStopped, placesIn, planMove, unitsOf } from "./move.mjs";
import { composeOf, foldersSpec, partsOf, withWrite } from "./folders.mjs";
import { planOf, runView } from "./lib.mjs";

const KINO = "C:/Kino-v2";
const labels = { "com.docker.compose.project": "kino", "com.docker.compose.project.working_dir": "C:\\Kino-v2\\installation", "com.docker.compose.project.config_files": "C:\\Kino-v2\\installation\\compose.yaml" };
const win = (path) => partsOf("windows", path);
const given = { main: "C:/Bibliotheque", share: null, folders: [{ name: "Film", path: "C:/Bibliotheque/Film", write: true }, { name: "Docs", path: "E:/Docs" }] };
const plan = (what, path, g = given) => planMove("windows", g, what, win(path), KINO);

test("what can move: each folder alone, unless it is inside another one added", () => {
  assert.deepEqual(unitsOf("windows", given).map((u) => [u.what, u.path, u.with]), [
    ["main", "C:/Bibliotheque", null], ["folder:Film", "C:/Bibliotheque/Film", null], ["folder:Docs", "E:/Docs", null], ["downloads", "C:/Bibliotheque/Telechargements", null], ["temp", "C:/Bibliotheque/Telechargements/en-cours", null]]);
  assert.deepEqual(unitsOf("windows", given).map((u) => u.seen), [undefined, "/media/Film", undefined, undefined, undefined]);
  const nested = { ...given, folders: [{ name: "Manga", path: "C:/Bibliotheque/Manga" }, { name: "Films", path: "C:/Bibliotheque/Manga/Films" }, { name: "Tout", path: "C:/Bibliotheque" }] };
  assert.deepEqual(unitsOf("windows", nested).map((u) => u.with), [null, "folder:Tout", "folder:Manga", "main", null, null]);
  const twice = { main: null, share: null, folders: [{ name: "a", path: "E:/Docs" }, { name: "b", path: "E:/docs" }] };
  assert.deepEqual(unitsOf("windows", twice).map((u) => u.with), [null, "folder:a"], "the same folder twice: one moves, the other follows");
});

test("the main folder moves with what is inside it; its own paths in Kino do not change", () => {
  const p = plan("main", "D:/");
  assert.deepEqual([p.from, p.to], ["C:/Bibliotheque", "D:/Bibliotheque"]);
  assert.deepEqual(p.folders, [{ name: "Film", path: "D:/Bibliotheque/Film", write: true }, { name: "Docs", path: "E:/Docs" }]);
  assert.equal(p.share, null);
  assert.equal(p.main, "KINO_MEDIA='/run/desktop/mnt/host/d/Bibliotheque'\n");
  assert.equal(plan("main", "D:/", { ...given, share: "C:/Bibliotheque/Kino-Telechargements" }).share, "D:/Bibliotheque/Kino-Telechargements");
  assert.equal(plan("main", "D:/", { ...given, share: "F:/Kino-Telechargements" }).share, "F:/Kino-Telechargements");
});

test("a folder added, and the downloads, move alone", () => {
  const docs = plan("folder:Docs", "D:/Kino");
  assert.deepEqual([docs.to, docs.main, docs.folders[1].path, docs.folders[0].path], ["D:/Kino/Docs", "", "D:/Kino/Docs", "C:/Bibliotheque/Film"]);
  const down = plan("downloads", "D:/");
  assert.deepEqual([down.from, down.to, down.share, down.main], ["C:/Bibliotheque/Telechargements", "D:/Kino-Telechargements", "D:/Kino-Telechargements", ""]);
  assert.deepEqual(down.folders, given.folders);
});

test("a folder of the same name made beforehand is used, a whole disk gets a name", () => {
  const first = (system, unit, path) => placesIn(system, unit, partsOf(system, path))[0];
  assert.equal(first("windows", { what: "main", path: "C:/Bibliotheque" }, "D:/Bibliotheque"), "D:/Bibliotheque");
  assert.equal(first("windows", { what: "folder:Disque E", path: "E:/" }, "D:/"), "D:/Disque E");
  assert.equal(first("linux", { what: "main", path: "/volume1/video" }, "/volume2"), "/volume2/video");
});

test("the owner's own « Film » on the new disk is left alone", () => {
  assert.deepEqual(placesIn("windows", { what: "folder:Film", path: "C:/Bibliotheque/Film" }, win("D:/")).slice(0, 2), ["D:/Film", "D:/Film (Kino)"]);
  assert.deepEqual(placesIn("windows", { what: "folder:Film", path: "C:/Bibliotheque/Film" }, win("D:/Film")).slice(0, 2), ["D:/Film", "D:/Film/Film"]);
  assert.equal(placesIn("windows", { what: "folder:Film", path: "D:/Film (Kino)" }, win("E:/"))[0], "E:/Film", "the added word is not kept");
  assert.equal(planMove("windows", given, "folder:Film", win("D:/"), KINO, 1).to, "D:/Film (Kino)");
});

test("one folder leaves the main one: the download programs still find it at its old place, the server never depends on it", () => {
  const p = plan("folder:Film", "D:/");
  assert.deepEqual([p.from, p.to, p.main, p.share], ["C:/Bibliotheque/Film", "D:/Film", "", null]);
  assert.deepEqual(p.folders, [{ name: "Film", write: true, path: "D:/Film", at: "Film" }, given.folders[1]]);
  const { services } = JSON.parse(composeOf("windows", p.folders, true).split("\n").slice(1).join("\n"));
  assert.deepEqual(services.kino.volumes.map((v) => v.target), ["/dossiers/Film", "/dossiers/Docs"]);
  assert.deepEqual(services.radarr.volumes.map((v) => [v.source, v.target, v.read_only]), [["/run/desktop/mnt/host/d/Film", "/dossiers/Film", false], ["/run/desktop/mnt/host/d/Film", "/media/Film", false]]);
  assert.equal(services.qbittorrent, undefined);
  assert.equal(withWrite(p.folders, false)[0].at, "Film", "opening or closing the folders to downloads keeps it");

  const out = { ...given, folders: p.folders };
  assert.deepEqual(plan("folder:Film", "E:/", out).folders[0], { name: "Film", write: true, path: "E:/Film", at: "Film" }, "on to a third disk");
  assert.deepEqual(plan("folder:Film", "C:/Bibliotheque", out).folders[0], { name: "Film", write: true, path: "C:/Bibliotheque/Film" }, "and back home");
  const main = plan("main", "F:/", out);
  assert.deepEqual([main.to, main.folders[0].path, main.folders[0].at], ["F:/Bibliotheque", "D:/Film", "Film"], "it stays where it is when the main folder moves later");
  assert.equal(inUse("windows", out, "C:/Bibliotheque/Film"), false, "its old copy may be erased");
});

test("the files being downloaded go to a fast disk, and back with the downloads", () => {
  const p = plan("temp", "C:/");
  assert.deepEqual([p.from, p.to, p.temp, p.share, p.main], ["C:/Bibliotheque/Telechargements/en-cours", "C:/Kino-En-cours", "C:/Kino-En-cours", null, ""]);
  const { services } = JSON.parse(composeOf("windows", given.folders, true, null, p.temp).split("\n").slice(1).join("\n"));
  assert.equal(services.kino.labels["kino.temp"], "C:/Kino-En-cours");
  const seen = (s) => (services[s]?.volumes || []).filter((v) => v.target === "/media/Telechargements/en-cours").map((v) => v.source);
  assert.deepEqual([seen("qbittorrent"), seen("kino-requests"), seen("radarr"), seen("kino")], [["/run/desktop/mnt/host/c/Kino-En-cours"], ["/run/desktop/mnt/host/c/Kino-En-cours"], [], []]);
  const on = { ...given, temp: p.temp };
  assert.equal(plan("main", "D:/", on).temp, "C:/Kino-En-cours", "it stays there when the rest moves");
  assert.equal(plan("downloads", "D:/", on).temp, "C:/Kino-En-cours");
  for (const back of ["C:/Bibliotheque/Telechargements", "C:/Bibliotheque/Telechargements/en-cours"]) {
    const off = plan("temp", back, on);
    assert.deepEqual([off.from, off.to, off.temp], ["C:/Kino-En-cours", "C:/Bibliotheque/Telechargements/en-cours", null]);
  }
  assert.equal(plan("temp", "C:/Bibliotheque/Telechargements").refused, "same");
  assert.equal(plan("temp", "C:/Bibliotheque/Film").refused, "inside", "never among the films");
  const spec = foldersSpec(planOf(labels), "docker:cli", labels, "windows", p.folders, { downloads: true, temp: p.temp, node: "x", move: { what: "temp", from: p.from, to: p.to } });
  assert.ok(spec.Env.includes("KINO_ONCE=yes"));
});

test("a move cut short does not leave the downloads stopped", () => {
  const c = (service, State) => ({ Id: service, State, Labels: { "com.docker.compose.service": service } });
  const list = [c("kino", "running"), c("qbittorrent", "exited"), c("radarr", "created"), c("sonarr", "running"), c("caddy", "exited")];
  assert.deepEqual(leftStopped({ state: "failed", target: "move" }, list), ["qbittorrent", "radarr"]);
  assert.deepEqual(leftStopped({ state: "running", target: "move" }, list), [], "they are stopped on purpose during the copy");
  assert.deepEqual(leftStopped({ state: "failed", target: "programs" }, list), []);
});

test("places refused", () => {
  const no = (what, path, g) => plan(what, path, g).refused;
  assert.equal(no("nothing", "D:/"), "unknown");
  assert.equal(planMove("windows", { ...given, folders: [{ name: "a", path: "E:/Docs" }, { name: "b", path: "E:/Docs/b" }] }, "folder:b", win("D:/"), KINO).refused, "follows");
  assert.equal(planMove("windows", given, "main", win("D:/"), KINO, 9).refused, "taken");
  assert.equal(no("folder:Film", "C:/Bibliotheque"), "same");
  assert.equal(no("folder:Film", "C:/Bibliotheque/Manga"), "inside");
  assert.equal(planMove("windows", given, "main", null, KINO).refused, "place");
  assert.equal(no("main", "C:/Kino-v2"), "place");
  assert.equal(no("main", "C:/"), "same");
  assert.equal(no("main", "C:/Bibliotheque/Film"), "inside");
  assert.equal(no("main", "E:/Docs/Encore"), "inside", "its films would show twice");
  assert.equal(no("folder:Docs", "C:/Bibliotheque"), "inside");
  assert.equal(no("downloads", "C:/Bibliotheque/Telechargements"), "inside");
});

test("an old copy inside the folder that moves stays behind, and is not erased while Kino uses it", () => {
  const old = [{ path: "C:/Bibliotheque/Telechargements" }, { path: "F:/Ancien" }, { path: "C:/Bibliotheque" }];
  assert.deepEqual(leftBehind("windows", "C:/Bibliotheque", old), ["Telechargements"]);
  assert.equal(inUse("windows", given, "C:/Bibliotheque"), true);
  assert.equal(inUse("windows", given, "E:/"), true, "something Kino reads is inside");
  assert.equal(inUse("windows", given, "F:/Ancien"), false);
  assert.equal(inUse("windows", { ...given, share: "D:/Kino-Telechargements" }, "C:/Bibliotheque/Telechargements"), false, "the downloads left the main folder");
});


test("the job copies with this service's own image, and the page reads back how far it is", () => {
  const p = plan("main", "D:/");
  const spec = foldersSpec(planOf(labels), "docker:cli", labels, "windows", p.folders, { downloads: true, share: p.share, node: "sha256:abc", move: { what: "main", from: p.from, to: p.to, main: p.main, skip: ["Telechargements"] } });
  assert.ok(spec.Env.includes("KINO_MAIN=KINO_MEDIA='/run/desktop/mnt/host/d/Bibliotheque'"));
  assert.ok(spec.Env.includes("KINO_NODE=sha256:abc"));
  assert.deepEqual(JSON.parse(spec.Env.find((e) => e.startsWith("KINO_WHAT=")).slice(10)), { what: "main", from: p.from, to: p.to, skip: ["Telechargements"] });
  assert.deepEqual(spec.HostConfig.Mounts.map((m) => [m.Source, m.Target]), [["/run/desktop/mnt/host/c/Bibliotheque", "/from"], ["/run/desktop/mnt/host/d/Bibliotheque", "/to"]]);
  const view = (Running, logs) => runView({ State: { Running, ExitCode: 1 }, Config: { Labels: spec.Labels } }, logs);
  const now = view(true, "KINO_STEP move\nKINO_PROGRESS 5 10\nKINO_STEP move\nKINO_PROGRESS 7 10\n");
  assert.deepEqual([now.target, now.step, now.progress, now.move], ["move", "move", { done: 7, total: 10 }, { what: "main", from: p.from, to: p.to }]);
  const full = view(false, "KINO_ROOM 500 20\nKINO_FAIL room\n");
  assert.deepEqual([full.reason, full.room], ["room", { need: 500, free: 20 }]);
  assert.equal(view(false, 'KINO_FILE "a b.mkv"\nKINO_FAIL read\n').file, "a b.mkv");
});

test("erasing an old folder: no Docker, no network, the new place only read; nothing mounted when it is gone", () => {
  const old = { what: "main", path: "C:/Bibliotheque", to: "D:/Bibliotheque" };
  const spec = cleanSpec(planOf(labels), "sha256:abc", "windows", old, "D:/Bibliotheque", false);
  assert.equal(spec.HostConfig.NetworkMode, "none");
  assert.deepEqual(spec.HostConfig.Mounts.map((m) => [m.Target, Boolean(m.ReadOnly)]), [["/app", false], ["/from", false], ["/to", true]]);
  assert.ok(!JSON.stringify(spec).includes("docker.sock"));
  assert.equal(cleanSpec(planOf(labels), "sha256:abc", "windows", old, "D:/Bibliotheque", true).HostConfig.Mounts.length, 1);
});
