// Tests of Kino's optional parts turned on from its administration: node --test services/updater
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { foldersScript, WITH_FOLDERS } from "./folders.mjs";
import { planOf, runView } from "./lib.mjs";
import { OPTIONS, envLines, optionJob, optionScript, optionsOf, remoteSettings, tarOf, vpnSettings } from "./options.mjs";

const KEY = `${"A".repeat(42)}A=`;
const TOKEN = "ab".repeat(32);
const labels = { "com.docker.compose.project": "kino", "com.docker.compose.project.working_dir": "C:\\Kino-v2\\installation", "com.docker.compose.project.config_files": "C:\\Kino-v2\\installation\\compose.yaml" };
const refused = (vpn, rx) => assert.rejects(vpnSettings(vpn, () => { throw new Error("must not ask"); }), rx);

test("a NordVPN token is enough: Kino asks NordVPN for the key itself", async () => {
  let asked;
  const get = async (url, options) => { asked = { url, auth: options.headers.Authorization }; return { ok: true, status: 200, json: async () => ({ nordlynx_private_key: KEY, username: "service", password: "secret" }) }; };
  const wire = await vpnSettings({ provider: "nordvpn", country: "France", token: ` ${TOKEN} ` }, get);
  assert.equal(wire.KINO_VPN_WIREGUARD_KEY, KEY);
  assert.equal(wire.KINO_VPN_PASSWORD, "");
  assert.match(asked.url, /^https:\/\/api\.nordvpn\.com\//);
  assert.equal(Buffer.from(asked.auth.slice(6), "base64").toString(), `token:${TOKEN}`);
  const open = await vpnSettings({ provider: "nordvpn", country: "France", type: "openvpn", token: TOKEN }, get);
  assert.deepEqual([open.KINO_VPN_TYPE, open.KINO_VPN_USER, open.KINO_VPN_WIREGUARD_KEY], ["openvpn", "service", ""]);
  await assert.rejects(vpnSettings({ provider: "nordvpn", country: "France", token: TOKEN }, async () => ({ ok: false, status: 401 })), /refuse ce jeton/);
  await assert.rejects(vpnSettings({ provider: "nordvpn", country: "France", token: TOKEN }, async () => { throw new Error("offline"); }), /ne répond pas/);
});

test("the other providers give a key, and an address for some", async () => {
  assert.equal((await vpnSettings({ provider: "protonvpn", country: "Switzerland", key: KEY })).KINO_VPN_PROVIDER, "protonvpn");
  assert.equal((await vpnSettings({ provider: "mullvad", country: "Sweden", key: KEY, address: "10.64.0.2/32" })).KINO_VPN_WIREGUARD_ADDRESS, "10.64.0.2/32");
  await refused({ provider: "mullvad", country: "Sweden", key: KEY }, /adresse WireGuard/);
  await refused({ provider: "mullvad", country: "Sweden", type: "openvpn", user: "abcd", password: "abcd" }, /WireGuard/);
  await refused({ provider: "protonvpn", country: "France", key: "abc" }, /44 caractères/);
  await refused({ provider: "protonvpn", country: "France", type: "openvpn", user: "a b", password: "x'y" }, /OpenVPN/);
  await refused({ provider: "nordvpn", country: "France", token: "abc" }, /64 caractères/);
  await refused({ provider: "constructor", country: "France" }, /fournisseur/);
  await refused({ provider: "nordvpn", country: "France\nX=1", token: TOKEN }, /pays/);
  assert.equal(await vpnSettings(undefined), null, "nothing sent: what .env holds stays");
});

test("the Internet address: the name alone or as shown by DuckDNS", () => {
  const token = "12345678-1234-1234-1234-123456789abc";
  assert.equal(remoteSettings({ name: "https://MonKino.duckdns.org/", token }).KINO_DUCKDNS_NAME, "monkino");
  assert.throws(() => remoteSettings({ name: "mon kino", token }), /DuckDNS/);
  assert.throws(() => remoteSettings({ name: "monkino", token: "abc" }), /jeton/);
});

test("nothing written in .env can become another setting", () => {
  assert.equal(envLines({ KINO_MEDIA: "D:/Mes $films #1", KINO_VPN_USER: "" }), "KINO_MEDIA='D:/Mes $films #1'\nKINO_VPN_USER=\n");
  assert.equal(envLines({ KINO_MEDIA: "D:/L'été" }), "KINO_MEDIA=\"D:/L'été\"\n");
  assert.throws(() => envLines({ KINO_MEDIA: "a\nCOMPOSE_FILE=x" }));
  assert.throws(() => envLines({ KINO_MEDIA: "D:/L'\"été$" }), /renomme/);
});

test("the job never shows a key: not in its settings, only in the file put into it", () => {
  const { spec, file } = optionJob(planOf(labels), "docker:cli", labels, "windows", { option: "downloads", on: true, was: false, settings: { KINO_VPN_WIREGUARD_KEY: KEY } });
  assert.doesNotMatch(JSON.stringify(spec), new RegExp("A{20}"));
  assert.ok(file.includes(KEY));
  assert.ok(spec.Env.includes("KINO_FILES=compose.yaml") && spec.Env.includes("KINO_TURN=on"));
  assert.equal(runView({ State: { Running: true }, Config: { Labels: spec.Labels } }, "KINO_STEP vpn").target, "option:downloads");
  assert.equal(runView({ State: { ExitCode: 1 }, Config: { Labels: spec.Labels } }, "KINO_FAIL vpn").reason, "vpn");
});

test("turning downloads on or off names the added folders again, with or without the programs that file there", () => {
  const folders = [{ name: "Films", path: "D:/Films", write: true }];
  const given = (option, on, list = folders) => optionJob(planOf(labels), "docker:cli", labels, "windows", { option, on, was: !on, folders: list }).spec.Env.find((e) => e.startsWith("KINO_FOLDERS="));
  assert.match(given("downloads", true), /"radarr"/);
  assert.doesNotMatch(given("downloads", false), /"radarr"/);
  assert.match(given("downloads", false), /"write\\":true|write/);
  assert.equal(given("remote", true), "KINO_FOLDERS=");
  const { spec } = optionJob(planOf(labels), "docker:cli", labels, "windows", { option: "downloads", on: true, was: false, share: "D:/Kino-Telechargements" });
  assert.ok(spec.Env.some((e) => e.startsWith("KINO_FOLDERS=") && e.includes("/mnt/host/d/Kino-Telechargements")), "the folder of the downloads is kept");
  assert.equal(given("downloads", true, []), "KINO_FOLDERS=");
});

test("what is on comes from the containers, without any key", () => {
  const gluetun = { Config: { Env: ["VPN_SERVICE_PROVIDER=nordvpn", "SERVER_COUNTRIES=France", "VPN_TYPE=wireguard", `WIREGUARD_PRIVATE_KEY=${KEY}`] }, State: { Status: "running", Health: { Status: "healthy" } } };
  const view = optionsOf({ gluetun, kino: { HostConfig: { DeviceRequests: [{ Driver: "nvidia" }] } } });
  assert.deepEqual(view.downloads, { on: true, vpn: { provider: "nordvpn", country: "France", type: "wireguard", state: "healthy" } });
  assert.equal(view.nvidia.on, true);
  for (const HostConfig of [{ Runtime: "nvidia" }, { DeviceRequests: [{ Driver: "", Capabilities: [["gpu"]] }] }]) assert.equal(optionsOf({ kino: { HostConfig } }).nvidia.on, true, "given by hand");
  assert.deepEqual([optionsOf({}).federation.on, optionsOf({ "kino-federation": { State: { Status: "running" } } }).federation], [false, { on: true, state: "running" }]);
  assert.equal(optionsOf({ kino: { HostConfig: { Runtime: "runc", DeviceRequests: null } } }).nvidia.on, false);
  assert.equal(view.remote.on, false);
  assert.doesNotMatch(JSON.stringify(view), /AAAA/);
});

test("every option names services its Compose file has", () => {
  for (const { file, services } of Object.values(OPTIONS)) {
    const compose = readFileSync(new URL(`../../installation/${file}`, import.meta.url), "utf8");
    for (const s of services) assert.match(compose, new RegExp(`^  ${s}:`, "m"), `${file}: ${s}`);
  }
});

const hasSh = spawnSync("sh", ["-c", "exit 0"]).status === 0;
test("the script is valid shell, and so are those that keep the options", { skip: !hasSh }, () => {
  for (const script of [optionScript(), foldersScript()]) execFileSync("sh", ["-n"], { input: script });
});

test("later jobs follow .env: an option added there is kept, one removed stays off", { skip: !hasSh }, () => {
  const dir = mkdtempSync(join(tmpdir(), "kino-options-"));
  for (const f of ["compose.remote.yaml", "compose.downloads.yaml"]) writeFileSync(join(dir, f), "");
  const files = (line, started) => {
    writeFileSync(join(dir, ".env"), line);
    return execFileSync("sh", ["-c", `${WITH_FOLDERS}\nprintf %s "$COMPOSE_FILE"`], { cwd: dir, env: { ...process.env, KINO_DIR: "/k", COMPOSE_FILE: started, MSYS_NO_PATHCONV: "1", MSYS2_ENV_CONV_EXCL: "*" } }).toString();
  };
  const at = (...names) => names.map((n) => `/k/installation/${n}`).join(":");
  assert.equal(files("COMPOSE_FILE=compose.yaml;compose.downloads.yaml\n", at("compose.yaml")), at("compose.yaml", "compose.downloads.yaml"));
  assert.equal(files("COMPOSE_FILE=compose.yaml\n", at("compose.yaml", "compose.remote.yaml")), at("compose.yaml"));
  assert.equal(files("TZ=Europe/Paris\n", at("compose.yaml", "compose.remote.yaml")), at("compose.yaml", "compose.remote.yaml"));
});

test("the archive is one Docker can open", { skip: spawnSync("tar", ["--version"]).status !== 0 }, () => {
  assert.equal(execFileSync("tar", ["-xO", "kino-settings"], { input: tarOf("kino-settings", "A='é'\n") }).toString(), "A='é'\n");
});
