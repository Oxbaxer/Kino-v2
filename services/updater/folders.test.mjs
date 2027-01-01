// Tests of the folders given to Kino from its administration: node --test services/updater
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { FILERS, alreadySeen, composeOf, shareIn, shareOf, withWrite, entriesOf, foldersScript, foldersSpec, givenOf, kinoDirOf, lookSpec, mayAdd, nameAgain, nameFor, partsOf, pathOf, systemOf } from "./folders.mjs";
import { planOf, runView, updateScript } from "./lib.mjs";
import { programScript } from "./programs.mjs";

const KINO = "C:\\Kino-v2";
const add = (system, path, kino = KINO) => mayAdd(system, partsOf(system, path), kino);

test("the kind of computer comes from the folder Kino was started in", () => {
  assert.equal(systemOf("C:\\Kino-v2\\installation"), "windows");
  assert.equal(systemOf("/Users/ana/Kino-v2/installation"), "mac");
  assert.equal(systemOf("/volume1/docker/kino/installation"), "linux");
});

test("Windows stays Windows once Kino was started again from a container", () => {
  const files = ["compose.yaml", "compose.dossiers.yaml"].map((f) => `/run/desktop/mnt/host/c/Kino-v2/installation/${f}`).join(",");
  const labels = { "com.docker.compose.project": "kino", "com.docker.compose.project.working_dir": "/run/desktop/mnt/host/c/Kino-v2/installation", "com.docker.compose.project.config_files": files };
  const system = systemOf(labels["com.docker.compose.project.working_dir"]);
  assert.equal(system, "windows");
  const kino = kinoDirOf(system, labels["com.docker.compose.project.working_dir"]);
  assert.equal(kino, "C:/Kino-v2");
  assert.equal(kinoDirOf("windows", "C:\\Kino-v2\\installation"), "C:/Kino-v2");
  assert.equal(kinoDirOf("linux", "/srv/kino/installation"), "/srv/kino");
  assert.equal(add("windows", "C:/Kino-v2", kino), false);
  assert.equal(add("windows", "C:/Bibliotheque/serie", kino), true);
  const env = foldersSpec(planOf(labels), "docker:cli", labels, system, []).Env;
  assert.ok(env.includes("KINO_FILES=compose.yaml") && env.includes("KINO_SEP=;"));
});

test("a film folder is accepted, on any disk", () => {
  for (const p of ["D:/", "D:/Films", "C:/Films", "C:/Users/ana/Videos", "E:/Mes films/Été"]) assert.equal(add("windows", p), true, p);
  for (const p of ["/volume1/video", "/mnt/disque/films", "/home/ana/films"]) assert.equal(add("linux", p, "/srv/kino"), true, p);
  assert.equal(add("mac", "/Volumes/Films", "/Users/ana/Kino-v2"), true);
});

test("system, hidden and private folders cannot even be looked into", () => {
  for (const p of ["C:/Windows", "c:/windows/System32", "C:/Program Files", "C:/Users/ana/AppData/Roaming", "C:/Users/ana/.ssh", "D:/$RECYCLE.BIN", "D:/Films/../Windows", "D:\\Films", "Films", "//serveur/films"]) assert.equal(partsOf("windows", p), null, p);
  for (const p of ["/etc", "/var/lib/docker", "/proc/1", "/root", "/home/ana/.ssh", "/volume1/@docker", "films", "/a\n/b", "/mnt/a:b"]) assert.equal(partsOf("linux", p), null, p);
  assert.equal(partsOf("mac", "/Users/ana/Library/Keychains"), null);
  assert.equal(partsOf("windows", undefined), null);
});

test("a whole system disk, someone's whole home, and Kino's own folder are refused", () => {
  for (const p of ["C:/", "C:/Users", "C:/Users/ana", "C:/Kino-v2", "c:/kino-v2/installation"]) assert.equal(add("windows", p), false, p);
  assert.equal(add("windows", "D:/Logiciels", "D:\\Logiciels\\Kino"), false, "around Kino's folder: its .env would be inside");
  for (const p of ["/home", "/home/ana", "/srv", "/srv/kino"]) assert.equal(add("linux", p, "/srv/kino"), false, p);
  assert.equal(mayAdd("linux", [], "/srv/kino"), false);
});

test("the disks, then the folders one may open, in order", () => {
  assert.deepEqual(entriesOf("windows", [], ["d", "wsl", "c"], KINO), [{ name: "C:", path: "C:/", add: false }, { name: "D:", path: "D:/", add: true }]);
  assert.deepEqual(entriesOf("windows", ["C:"], ["Windows", "Films", ".git", "Users"], KINO).map((e) => [e.path, e.add]), [["C:/Films", true], ["C:/Users", false]]);
  assert.equal(pathOf("linux", ["mnt", "films"]), "/mnt/films");
});

test("a folder Kino already sees needs no restart: where it is inside Kino is given", () => {
  const inspect = { Mounts: [{ Destination: "/media", Source: "/run/desktop/mnt/host/d/Bibliotheque" }], Config: { Labels: { "kino.folders": '[{"name":"Séries","path":"E:/Séries"}]' } } };
  const given = givenOf("windows", inspect);
  assert.equal(given.main, "D:/Bibliotheque");
  assert.equal(alreadySeen("windows", partsOf("windows", "D:/bibliotheque/Docs"), given), "/media/Docs");
  assert.equal(alreadySeen("windows", partsOf("windows", "E:/Séries"), given), "/dossiers/Séries");
  assert.equal(alreadySeen("windows", partsOf("windows", "D:/Bibliotheque2"), given), null);
  assert.deepEqual(givenOf("linux", { Config: { Labels: { "kino.folders": "oops" } } }), { main: null, share: null, temp: null, folders: [] });
});

test("two folders of the same name keep different names", () => {
  assert.equal(nameFor(["D:", "Films"], []), "Films");
  assert.equal(nameFor(["E:", "films"], ["Films"]), "films 2");
  assert.equal(nameFor(["D:"], []), "Disque D");
  assert.equal(nameFor(["mnt", 'a"$b:c'], []), "abc");
});

test("the Compose file gives every folder read-only, and no name can change its meaning", () => {
  const file = JSON.parse(composeOf("windows", [{ name: "Été $HOME", path: "D:/Été $HOME" }]).replace(/^#.*\n/, ""));
  assert.deepEqual(file.services.kino.volumes, [{ type: "bind", source: "/run/desktop/mnt/host/d/Été $$HOME", target: "/dossiers/Été $$HOME", read_only: true, bind: { create_host_path: true } }]);
  assert.deepEqual(Object.keys(file.services), ["kino"]);
});

test("allowed by the owner, the programs that file downloads write in the same folders; the server still only reads", () => {
  const services = (folders, downloads) => JSON.parse(composeOf("windows", folders, downloads).replace(/^#.*\n/, "")).services;
  const folders = [{ name: "Films", path: "D:/Films" }];
  assert.deepEqual(Object.keys(services(folders, true)), ["kino"]);
  const open = withWrite(folders, true);
  assert.deepEqual(Object.keys(services(open, false)), ["kino"], "named without compose.downloads.yaml, Compose would refuse the file");
  const on = services(open, true);
  assert.deepEqual(Object.keys(on), ["kino", ...FILERS]);
  assert.equal(on.kino.volumes[0].read_only, true);
  for (const s of FILERS) assert.deepEqual(on[s].volumes, [{ type: "bind", source: "/run/desktop/mnt/host/d/Films", target: "/dossiers/Films", read_only: false, bind: { create_host_path: true } }]);
  assert.deepEqual(withWrite(open, false), folders);
});

test("the downloads may live in a folder of their own, seen at the same place by every program that uses them", () => {
  const file = (downloads) => JSON.parse(composeOf("windows", [], downloads, "D:/Kino-Telechargements").replace(/^#.*\n/, "")).services;
  const on = file(true);
  assert.deepEqual(Object.keys(on), ["kino", "qbittorrent", ...FILERS]);
  assert.deepEqual(on.qbittorrent.volumes.map((v) => [v.source, v.target, v.read_only]), [["/run/desktop/mnt/host/d/Kino-Telechargements", "/media/Telechargements", false]]);
  assert.deepEqual(on.kino.volumes, []);
  assert.equal(givenOf("windows", { Config: { Labels: file(false).kino.labels } }).share, "D:/Kino-Telechargements", "remembered while downloads are off");
  assert.equal(shareIn("D:/"), "D:/Kino-Telechargements");
  assert.equal(shareIn("D:/Kino-Telechargements"), "D:/Kino-Telechargements");
  assert.equal(shareOf({ main: "C:/Kino/media", share: null }), "C:/Kino/media/Telechargements");
});

test("looking at the disks: read-only, no network, no right but reading", () => {
  const spec = lookSpec("windows", "node", ["D:", "Films"]);
  assert.deepEqual(spec.HostConfig.Binds, ["/run/desktop/mnt/host:/h:ro"]);
  assert.equal(spec.HostConfig.NetworkMode, "none");
  assert.deepEqual(spec.Env, ['PARTS=["d","Films"]']);
  assert.deepEqual(lookSpec("mac", "node", ["Volumes", "Films"]).HostConfig.Binds, ["/Volumes:/h:ro"]);
});

test("the job uses the files the server was last started with, and is named for the pages", () => {
  const labels = { "com.docker.compose.project": "kino", "com.docker.compose.project.working_dir": "C:\\Kino-v2\\installation", "com.docker.compose.project.config_files": "C:\\Kino-v2\\installation\\compose.yaml,C:\\Kino-v2\\installation\\compose.nvidia.yaml,C:\\Kino-v2\\installation\\compose.dossiers.yaml" };
  const spec = foldersSpec(planOf(labels), "docker:cli", labels, "windows", []);
  assert.ok(spec.Env.includes("KINO_FILES=compose.yaml;compose.nvidia.yaml"));
  assert.ok(spec.Env.some((e) => e.startsWith("COMPOSE_FILE=") && e.includes("compose.nvidia.yaml")));
  assert.equal(runView({ State: { Running: true }, Config: { Labels: spec.Labels } }, "KINO_STEP start").target, "folders");
});

test("a folder of a backup keeps the name its libraries know, and nothing odd passes for one", () => {
  assert.equal(nameAgain("Disque D", ["Films"]), "Disque D");
  assert.equal(nameAgain("Mes films (VF) 2", []), "Mes films (VF) 2");
  for (const bad of ["films", "", " ", "../etc", "a/b", ".x", "a$b", "a:b", "a\nb", "x".repeat(80), 3, null]) assert.equal(nameAgain(bad, ["Films"]), null, String(bad));
});

test("every later update keeps the folders", () => {
  for (const script of [updateScript(), programScript(), foldersScript()]) assert.match(script, /\*compose\.dossiers\.yaml:\*\) ;;/);
});

const hasSh = spawnSync("sh", ["-c", "exit 0"]).status === 0;
test("the scripts are valid shell", { skip: !hasSh }, () => {
  for (const script of [updateScript(), programScript(), foldersScript()]) execFileSync("sh", ["-n"], { input: script });
});
