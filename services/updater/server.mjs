// Kino updater: « Mettre à jour » in Administration › Mise à jour, in one click. Zero dependencies, Node 24.
// It talks to Docker (the socket is mounted) only to start fixed jobs, with what the page sends checked against strict formats. The update is
// a short-lived container (kino-update-run, image docker:cli) that fetches the new Kino from GitHub, pulls the
// newer images and starts Kino again (lib.mjs updateScript). Its progress is read back from that container,
// so it survives this service being restarted by the update itself. Administrators only; no port is published.
//   GET  /health
//   GET  /update   (admin) { install: 'git'|'zip', installed: { version, branch, commit }, run: { state, step, reason, target, … } }
//   POST /update   (admin) { version? } starts an update: to the latest, or to one published version (going back);
//                  { programs: true } only fetches the newer images (qBittorrent, Radarr…), Kino's files unchanged
//   GET  /versions (admin) the versions published on GitHub (tags v…), newest first
//   GET  /programs (admin) each program Kino installs: its version, whether a newer one is out and its number (registries asked
//                  every 12 h, nothing downloaded) and the versions kept aside (programs.mjs)
//   POST /programs/:key/update   (admin) newer version of that one program, the current one kept aside first
//   POST /programs/:key/rollback (admin) { to: stamp } back to a version kept aside
//   GET  /folders (admin) the folders of this computer Kino sees: { main, folders: [{ name, path, target }], downloads, write, run }
//   GET  /folders/look?path= (admin) the folders inside one (names only, never a file); no path: the disks
//   POST /folders (admin) { path, name? } gives one more to the server, read-only, and starts it again; { seen } when it already sees it;
//        name: the one the libraries know it by, after a backup from another computer
//   PUT  /folders (admin) { write } lets finished downloads be filed in the added folders, or not any more
//   PUT  /folders/downloads (admin) { path } keeps the downloads, under way and shared, in another folder; those there already follow
//   GET  /move (admin) what can go to another disk, the old folders kept since, and where a move stands: { units, old, run } (move.mjs)
//   POST /move (admin) { what, path, ask? } copies it there, then Kino uses it there (ask: only { from, to }); DELETE /move stops the copy, nothing has changed
//   POST /move/clean (admin) { path } erases an old folder
//   DELETE /folders/:name (admin) takes one back. What may be given: folders.mjs
//   PUT  /backup-copy (admin) { path } copies every backup in that folder of this computer too; null: no more (copies.mjs)
//   GET  /options (admin) the optional parts of Kino, on or off, and Kino's main folder: { media, downloads, remote, nvidia, intel, federation, run }
//   POST /options/(downloads|remote|nvidia|intel|federation) (admin) { on, vpn?, media?, name?, token? } turns one on or off (options.mjs)
import { hostname } from "node:os";
import { createServer, request } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { createAdminGate } from "../keys/auth.mjs";
import { HttpError } from "../keys/lib.mjs";
import { PROGRAMS, REPO, RUN_NAME, VERSION, demuxLogs, gitHead, planOf, runSpec, runView, splitImage, versionsOf } from "./lib.mjs";
import { COPIER, FOLDERS, MOVE, MOVE_CLEAN, alreadySeen, entriesOf, foldersSpec, givenOf, isFull, kinoDirOf, lookName, lookSpec, mayAdd, nameAgain, nameFor, partsOf, pathOf, shareOf, sourceOf, systemOf, targetOf, withWrite } from "./folders.mjs";
import { OPTIONS, optionJob, optionsOf, remoteSettings, vpnSettings } from "./options.mjs";
import { COPIES, copiesIn, copiesJob } from "./copies.mjs";
import { DOWNLOADS, TEMP, cleanSpec, inUse, leftBehind, leftStopped, planMove, unitsOf } from "./move.mjs";
import { records } from "./transfer.mjs";
import { remoteVersion } from "./registry.mjs";
import { CHECK_EVERY_MS, ROLLBACK_REPO, checkDue, isNewer, isPinned, isProgram, isStamp, jobEnv, programSpec, programsOf, rollbacksOf } from "./programs.mjs";

const PORT = Number(process.env.UPDATER_PORT) || 8094;
const KINO_URL = (process.env.KINO_URL || "http://kino:8096").replace(/\/+$/, "");
// This very container (Docker names a container's host by its id), never a name: another Kino on the same computer could own it.
const SELF = hostname();
const IMAGE = process.env.UPDATER_IMAGE || "docker:cli";
const HERE = import.meta.dirname;
const SOCKET = "/var/run/docker.sock";
const DOCKER_TIMEOUT_MS = 30_000;
const PULL_TIMEOUT_MS = 10 * 60_000;
const TAGS_URL = REPO.replace("https://github.com/", "https://api.github.com/repos/") + "/tags?per_page=100";
const TAGS_MS = 60 * 60_000;
const BODY_MAX = 5_000;

const admin = createAdminGate({ kinoUrl: KINO_URL, refused: "Seuls les administrateurs peuvent mettre Kino à jour." });

/** One call to the Docker Engine API through its socket. */
function docker(method, path, body, timeout = DOCKER_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const raw = Buffer.isBuffer(body);
    const data = body === undefined ? null : raw ? body : Buffer.from(JSON.stringify(body));
    const req = request({
      socketPath: SOCKET, method, path, timeout,
      headers: data ? { "Content-Type": raw ? "application/x-tar" : "application/json", "Content-Length": data.length } : {},
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on("timeout", () => req.destroy(new Error("docker timeout")));
    req.on("error", reject);
    req.end(data);
  });
}

async function dockerJson(method, path, body, ok = [200, 201, 204]) {
  const res = await docker(method, path, body);
  if (!ok.includes(res.status)) throw Object.assign(new Error(`docker ${method} ${path.split("?")[0]}: ${res.status}`), { status: res.status });
  return res.body.length ? JSON.parse(res.body.toString("utf8")) : null;
}

async function currentRun() {
  const res = await docker("GET", `/containers/${RUN_NAME}/json`);
  if (res.status === 404) return runView(null, "");
  if (res.status !== 200) throw new Error(`docker inspect run: ${res.status}`);
  const logs = await docker("GET", `/containers/${RUN_NAME}/logs?stdout=1&stderr=1&tail=400`);
  return runView(JSON.parse(res.body.toString("utf8")), logs.status === 200 ? demuxLogs(logs.body) : "");
}

/** The image the update runs in: pulled only when missing locally (the answer streams until the pull ends). */
async function ensureImage() {
  const existing = await docker("GET", `/images/${encodeURIComponent(IMAGE)}/json`);
  if (existing.status === 200) return;
  const { name, tag } = splitImage(IMAGE);
  const res = await docker("POST", `/images/create?fromImage=${encodeURIComponent(name)}&tag=${encodeURIComponent(tag)}`, undefined, PULL_TIMEOUT_MS);
  const text = res.body.toString("utf8");
  if (res.status !== 200 || /"error"\s*:/.test(text)) throw new Error(`docker pull ${IMAGE}: ${res.status}`);
}

let preparing = null;   // { at, failed } while the run's container is being set up (pull, create, start)

let tags = null;   // { list, until }: GitHub's tags, read at most once an hour

async function versions() {
  if (tags && tags.until > Date.now()) return tags.list;
  const res = await fetch(TAGS_URL, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "kino-updater" }, signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res?.ok) throw new HttpError(503, "GitHub ne répond pas pour l’instant : la liste des versions n’est pas disponible.");
  tags = { list: versionsOf(await res.json()), until: Date.now() + TAGS_MS };
  return tags.list;
}

/** This copy's version (its version.json) and, for a git copy, its branch and commit. */
function installed() {
  let version = null;
  try {
    version = JSON.parse(readFileSync("/kino/gestion/version.json", "utf8")).version;
  } catch { /* unreadable: unknown */ }
  const head = gitHead((name) => {
    try { return readFileSync(`/kino/.git/${name}`, "utf8"); } catch { return null; }
  });
  return { version: VERSION.test(version || "") ? version : null, branch: head?.branch ?? null, commit: head?.commit ?? null };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > BODY_MAX) { reject(new HttpError(413, "Demande trop longue.")); req.destroy(); } else chunks.push(c);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) return resolve({});
      try { resolve(JSON.parse(text)); } catch { reject(new HttpError(400, "Demande illisible.")); }
    });
    req.on("error", reject);
  });
}

const q = (filters) => encodeURIComponent(JSON.stringify(filters));

async function currentPlan() {
  const self = await dockerJson("GET", `/containers/${SELF}/json`);
  return planOf(self?.Config?.Labels || {});
}

/** The programs installed: Kino's containers and, once per image, what that image says about itself. */
async function installedPrograms(plan) {
  const containers = await dockerJson("GET", `/containers/json?all=1&filters=${q({ label: [`com.docker.compose.project=${plan.project}`] })}`);
  const images = {};
  for (const id of new Set(containers.map((c) => c.ImageID))) {
    images[id] = await dockerJson("GET", `/images/${encodeURIComponent(id)}/json`, undefined, [200, 404]);
  }
  // A program whose names would not pass the script's checks is shown nowhere rather than block every update.
  return programsOf(containers, images).filter((p) => {
    try { return jobEnv([p]) !== ""; } catch { return false; }
  });
}

/** What the page shows: each program with the versions kept aside for it. */
async function programsView() {
  const plan = await currentPlan();
  const kept = await dockerJson("GET", `/images/json?filters=${q({ reference: [`${ROLLBACK_REPO}/*`] })}`);
  const images = kept.map((i) => ({ Id: i.Id, RepoTags: i.RepoTags, Config: { Labels: i.Labels || {} } }));
  const volumes = ((await dockerJson("GET", `/volumes?filters=${q({ label: ["kino.rollback"] })}`))?.Volumes || []).map((v) => v.Name);
  return (await installedPrograms(plan)).map((p) => ({
    key: p.key, label: p.label, what: p.what, image: p.image, version: p.version, created: p.created,
    containers: p.containers, saved: rollbacksOf(p.key, images, volumes),
    newer: isPinned(p.key) ? null : isNewer(p.image, { RepoDigests: p.repoDigests }, latest.digests[p.image] || null),
    newVersion: latest.versions[p.image] || "",
    checkedAt: latest.at,
  }));
}

/** Starts the job built by spec(plan, programs) in kino-update-run; file: a tar put in its /tmp first. */
async function start(spec, what, file) {
  if ((await currentRun()).state === "running") return;   // never stop a run under way
  const plan = await currentPlan();
  const programs = await installedPrograms(plan);
  try {
    await ensureImage();
  } catch (err) {
    throw Object.assign(err, { reason: "network" });
  }
  await dockerJson("DELETE", `/containers/${RUN_NAME}`, undefined, [204, 404]);
  await dockerJson("POST", `/containers/create?name=${RUN_NAME}`, spec(plan, programs), [201]);
  if (file) await dockerJson("PUT", `/containers/${RUN_NAME}/archive?path=/tmp`, file);
  await dockerJson("POST", `/containers/${RUN_NAME}/start`, undefined, [204, 304]);
  console.log(`updater: update started (project ${plan.project}, ${what})`);
}

async function status() {
  if (preparing && !preparing.failed) return { state: "running", step: "prepare", reason: null, target: preparing.target, move: preparing.move, startedAt: preparing.at, finishedAt: null };
  if (preparing?.failed) return { state: "failed", step: "prepare", reason: preparing.reason, target: preparing.target, move: preparing.move, startedAt: preparing.at, finishedAt: preparing.failed };
  return currentRun();
}

/** Claims the one run slot, then starts the job in the background. Checked and claimed before any wait, so two
 * clicks at once start one job. */
async function launch(target, spec, file, move = null) {
  if (preparing && !preparing.failed) throw new HttpError(409, "Une mise à jour est déjà en cours.");
  const claim = { at: new Date().toISOString(), failed: null, reason: null, target, move };
  preparing = claim;
  try {
    if ((await currentRun()).state === "running") throw new HttpError(409, "Une mise à jour est déjà en cours.");
  } catch (err) {
    preparing = null;
    throw err;
  }
  start(spec, target, file).then(() => { preparing = null; }, (err) => {
    console.error(`updater: could not start ${target} (${err.message})`);
    preparing = { ...claim, failed: new Date().toISOString(), reason: err.reason || "prepare" };
  });
}

/** POST /programs/:key/(update|rollback): one program, checked against what is installed and kept. */
async function programRoute(req, key, action) {
  if (!isProgram(key)) throw new HttpError(404, "Ce programme n’est pas installé par Kino.");
  if (action === "update" && isPinned(key)) throw new HttpError(400, "Le serveur Kino change avec une nouvelle version de Kino : utilise la page Mise à jour.");
  const body = await readBody(req);
  const to = action === "rollback" ? body?.to : null;
  if (action === "rollback" && !isStamp(to)) throw new HttpError(400, "Choisis une version gardée de côté.");
  const view = (await programsView()).find((p) => p.key === key);
  if (!view) throw new HttpError(404, "Ce programme n’est pas installé sur ce serveur.");
  if (action === "rollback" && !view.saved.some((s) => s.stamp === to)) throw new HttpError(404, "Cette version n’est plus gardée de côté.");
  await launch(`program:${key}:${action}`, (plan, programs) => {
    const program = programs.find((p) => p.key === key);
    if (!program) throw new Error("program gone");
    return programSpec(plan, IMAGE, program, action, to, new Date());
  });
  return { run: await status() };
}

// ---------- Folders of this computer ----------

/** The server's own container (its labels say how Kino was last started), and what it is given. */
async function serverSetup() {
  const { project } = await currentPlan();
  const [found] = await dockerJson("GET", `/containers/json?all=1&filters=${q({ label: [`com.docker.compose.project=${project}`, "com.docker.compose.service=kino"] })}`);
  if (!found) throw new Error("no server container");
  const inspect = await dockerJson("GET", `/containers/${found.Id}/json`);
  const labels = inspect.Config.Labels;
  const dir = labels["com.docker.compose.project.working_dir"];
  const system = systemOf(dir);
  return { labels, system, kinoDir: kinoDirOf(system, dir), given: givenOf(system, inspect) };
}

/** The image this service runs in: the one that is surely here, with Node. */
const ownImage = async () => (await dockerJson("GET", `/containers/${SELF}/json`)).Image;

/** The names of the folders inside one, or null when it is not there. */
async function look(system, parts) {
  if (system === "mac" && !parts.length) return ["Users", "Volumes"];
  const names = await peek(system, parts);
  return Array.isArray(names) ? names : null;
}

/** What the short-lived container read there (folders.mjs lookSpec). */
async function peek(system, parts, source) {
  const Image = await ownImage();
  const name = lookName(`${SELF} ${process.hrtime.bigint()}`);
  await dockerJson("POST", `/containers/create?name=${name}`, lookSpec(system, Image, parts, source), [201]);
  try {
    await dockerJson("POST", `/containers/${name}/start`, undefined, [204]);
    await dockerJson("POST", `/containers/${name}/wait`);
    const logs = await docker("GET", `/containers/${name}/logs?stdout=1`);
    return JSON.parse(demuxLogs(logs.body).trim() || "null");
  } finally {
    await docker("DELETE", `/containers/${name}?force=1`).catch(() => {});
  }
}

const GONE = "Ce dossier n’est plus là : vérifie que le disque est branché.";
const NOT_THIS = "Kino ne peut pas prendre ce dossier : choisis plutôt celui où sont rangés tes films.";

async function foldersView() {
  const [{ given }, downloads] = await Promise.all([serverSetup(), downloadsOn()]);
  return { main: given.main, share: shareOf(given), folders: given.folders.map((f) => ({ ...f, target: targetOf(f.name) })), downloads, write: isOpen(given.folders), run: await status() };
}

const downloadsOn = async () => optionsOf(await serviceContainers()).downloads.on;
/** Whether downloads may be filed in the added folders: one answer for all of them. */
const isOpen = (folders) => folders.some((f) => f.write);

async function applyFolders(setup, folders) {
  const downloads = await downloadsOn();
  await launch(FOLDERS, () => foldersSpec(planOf(setup.labels), IMAGE, setup.labels, setup.system, folders, { downloads, share: setup.given.share, temp: setup.given.temp }));
}

const REFUSED = {
  unknown: [404, "Ce dossier n’est plus relié à Kino."],
  follows: [409, "Ce dossier est dans un autre dossier de Kino : il suit quand l’autre change de disque."],
  place: [400, "Kino ne peut pas utiliser ce dossier : choisis-en un autre, sur le nouveau disque."],
  same: [409, "C’est déjà là que se trouve ce dossier."],
  taken: [409, "Il y a déjà des fichiers à cet endroit : vide ce dossier, ou choisis-en un autre."],
  inside: [409, "Ce dossier est dans un dossier que Kino lit déjà : choisis-en un autre, sur le nouveau disque."],
};

/** One folder goes inside another, on any disk: copied while Kino runs, then used there. ask: only says where it would go. */
async function moveTo(setup, what, path, ask = false) {
  const { system, given, kinoDir, labels } = setup;
  const parts = partsOf(system, path);
  let plan = planMove(system, given, what, parts, kinoDir);
  if (!plan.refused && !(await look(system, parts))) throw new HttpError(404, GONE);
  // The first place that holds nothing of the owner's.
  for (let n = 1; !plan.refused && await peek(system, partsOf(system, plan.to), plan.from) !== "free"; n += 1) plan = planMove(system, given, what, parts, kinoDir, n);
  if (plan.refused) throw new HttpError(...REFUSED[plan.refused]);
  if (ask) return { from: plan.from, to: plan.to };
  const [downloads, old, node] = [await downloadsOn(), await records(HERE), await ownImage()];
  const move = { what, from: plan.from, to: plan.to, main: plan.main, skip: leftBehind(system, plan.from, old) };
  await launch(MOVE, () => foldersSpec(planOf(labels), IMAGE, labels, system, plan.folders, { downloads, share: plan.share, temp: plan.temp, move, node }), undefined, { what, from: plan.from, to: plan.to });
  return null;
}

/** PUT /folders/downloads { path }: where files are kept while they download and are shared; what is there already follows. */
async function moveShare(setup, path) {
  await moveTo(setup, DOWNLOADS, path);
  return foldersView();
}

async function moveView() {
  const { system, given } = await serverSetup();
  const downloads = await downloadsOn();
  return { units: unitsOf(system, given).filter((u) => downloads || ![DOWNLOADS, TEMP].includes(u.what)), old: await records(HERE), run: await status() };
}

async function moveRoute(req, url) {
  if (req.method === "GET") return moveView();
  if (req.method === "DELETE") {
    const run = await status();
    if (run.state !== "running" || run.target !== MOVE || run.step !== "move") throw new HttpError(409, "Il n’y a plus rien à arrêter.");
    await dockerJson("POST", `/containers/${COPIER}/kill`, undefined, [204, 404, 409]);
    return moveView();
  }
  const body = await readBody(req);
  if (typeof body?.path !== "string") throw new HttpError(400, "Demande illisible.");
  const setup = await serverSetup();
  if (url.pathname === "/move") {
    const plan = await moveTo(setup, body.what, body.path, body.ask === true);
    return body.ask === true ? plan : moveView();
  }
  const { system, given, labels } = setup;
  const old = (await records(HERE)).find((o) => o.path === body.path);
  if (!old) throw new HttpError(404, "Cette ancienne copie a déjà été effacée.");
  if (inUse(system, given, old.path)) throw new HttpError(409, "Kino utilise de nouveau ce dossier : rien n’y est effacé.");
  const to = unitsOf(system, given).find((u) => u.what === old.what)?.path || old.to;
  const gone = !(await look(system, partsOf(system, old.path)));
  if (!gone && !(await look(system, partsOf(system, to)))) throw new HttpError(409, "Le nouveau dossier ne répond pas : branche son disque avant d’effacer l’ancienne copie.");
  const node = await ownImage();
  await launch(MOVE_CLEAN, () => cleanSpec(planOf(labels), node, system, old, to, gone), undefined, { what: old.what, from: old.path, to });
  return moveView();
}

/** PUT /backup-copy { path }: where backups are copied too, or nowhere any more. */
async function copiesRoute(req) {
  const path = (await readBody(req))?.path;
  if (path === undefined) throw new HttpError(400, "Demande illisible.");
  const { labels, system, kinoDir } = await serverSetup();
  let source = "";
  if (path !== null) {
    const parts = partsOf(system, path);
    if (!parts?.length || !mayAdd(system, parts, kinoDir)) throw new HttpError(400, "Kino ne peut pas utiliser ce dossier pour les copies : choisis-en un autre.");
    if (!(await look(system, parts))) throw new HttpError(404, GONE);
    source = sourceOf(system, copiesIn(pathOf(system, parts)));
  }
  const { spec, file } = copiesJob(planOf(labels), IMAGE, labels, system, source);
  await launch(COPIES, () => spec, file);
  return { run: await status() };
}

async function foldersRoute(req, url) {
  const setup = await serverSetup();
  const { system, given, kinoDir } = setup;
  if (url.pathname === "/folders/look") {
    const parts = partsOf(system, url.searchParams.get("path") || "");
    if (!parts) throw new HttpError(400, NOT_THIS);
    const names = await look(system, parts);
    if (!names) throw new HttpError(404, GONE);
    return { path: parts.length ? pathOf(system, parts) : "", up: parts.length > 1 ? pathOf(system, parts.slice(0, -1)) : "", add: mayAdd(system, parts, kinoDir), entries: entriesOf(system, parts, names, kinoDir) };
  }
  if (req.method === "GET") return foldersView();
  if (req.method === "PUT" && url.pathname === "/folders/downloads") return moveShare(setup, (await readBody(req))?.path);
  // The owner's yes (or no) to downloads being filed in their own folders.
  if (req.method === "PUT") {
    const write = (await readBody(req))?.write;
    if (typeof write !== "boolean") throw new HttpError(400, "Demande illisible.");
    if (!given.folders.length) throw new HttpError(409, "Ajoute d’abord un dossier à Kino.");
    await applyFolders(setup, withWrite(given.folders, write));
    return foldersView();
  }
  if (req.method === "DELETE") {
    const name = decodeURIComponent(url.pathname.slice("/folders/".length));
    const left = given.folders.filter((f) => f.name !== name);
    if (left.length === given.folders.length) throw new HttpError(404, "Ce dossier n’est pas relié à Kino.");
    await applyFolders(setup, left);
    return foldersView();
  }
  const body = await readBody(req);
  const parts = partsOf(system, body?.path);
  if (!parts?.length) throw new HttpError(400, NOT_THIS);
  const names = given.folders.map((f) => f.name);
  const again = body.name === undefined ? null : nameAgain(body.name, names);
  if (body.name !== undefined && !again) throw new HttpError(409, "Ce dossier est déjà retrouvé.");
  const seen = again ? null : alreadySeen(system, parts, given);
  if (!seen && !mayAdd(system, parts, kinoDir)) throw new HttpError(400, NOT_THIS);
  if (!(await look(system, parts))) throw new HttpError(404, GONE);
  if (seen) return { seen };
  if (isFull(given.folders)) throw new HttpError(409, "Kino a déjà 20 dossiers : retires-en un, ou regroupe-les.");
  const folder = { name: again || nameFor(parts, names), path: pathOf(system, parts) };
  await applyFolders(setup, withWrite([...given.folders, folder], isOpen(given.folders)));
  return { target: targetOf(folder.name), run: await status() };
}

// ---------- Optional parts ----------

/** The containers of this Kino, by service: { service: Docker's inspect }. */
async function serviceContainers() {
  const { project } = await currentPlan();
  const list = await dockerJson("GET", `/containers/json?all=1&filters=${q({ label: [`com.docker.compose.project=${project}`] })}`);
  const names = ["kino", "gluetun", "kino-requests", "caddy", "duckdns"];
  const wanted = list.filter((c) => names.includes(c.Labels["com.docker.compose.service"]));
  return Object.fromEntries(await Promise.all(wanted.map(async (c) => [c.Labels["com.docker.compose.service"], await dockerJson("GET", `/containers/${c.Id}/json`)])));
}

async function optionsView() {
  const [{ given }, found] = await Promise.all([serverSetup(), serviceContainers()]);
  return { media: given.main, share: shareOf(given), ...optionsOf(found), run: await status() };
}

/** The main folder asked for, checked: { moved, settings }. */
async function mainFolder({ system, given, kinoDir }, path) {
  if (path === undefined || path === null || path === given.main) return { moved: false, settings: {} };
  const parts = partsOf(system, path);
  if (!parts || !mayAdd(system, parts, kinoDir)) throw new HttpError(400, NOT_THIS);
  if (!(await look(system, parts))) throw new HttpError(404, GONE);
  return { moved: true, settings: { KINO_MEDIA: sourceOf(system, pathOf(system, parts)) } };
}

async function optionRoute(req, option) {
  const body = await readBody(req);
  if (typeof body?.on !== "boolean") throw new HttpError(400, "Demande illisible.");
  if ((await status()).state === "running") throw new HttpError(409, "Une mise à jour est déjà en cours.");
  const setup = await serverSetup();
  const was = optionsOf(await serviceContainers())[option].on;
  let change = { moved: false, settings: {} };
  if (option === "downloads" && body.on) {
    const folder = await mainFolder(setup, body.media);
    change = { moved: folder.moved, settings: { ...folder.settings, ...(await vpnSettings(body.vpn)) } };
  }
  // The address and its token are forgotten once turned off: links no longer use them.
  if (option === "remote") change = { moved: false, settings: body.on ? remoteSettings(body) : { KINO_DUCKDNS_NAME: "", KINO_DUCKDNS_TOKEN: "" } };
  const { spec, file } = optionJob(planOf(setup.labels), IMAGE, setup.labels, setup.system, { option, on: body.on, was, folders: setup.given.folders, share: setup.given.share, temp: setup.given.temp, ...change });
  await launch(`option:${option}`, () => spec, file);
  return { run: await status() };
}

const isMove = (method, path) => (path === "/move" ? ["GET", "POST", "DELETE"].includes(method) : method === "POST" && path === "/move/clean");
const isFolders = (method, path) => (path === "/folders" ? ["GET", "POST", "PUT"].includes(method)
  : path === "/folders/downloads" ? method === "PUT" || method === "DELETE" : path === "/folders/look" ? method === "GET" : method === "DELETE" && /^\/folders\/[^/]+$/.test(path));

async function route(req, url) {
  if (req.method === "GET" && url.pathname === "/health") return { up: true };
  const program = /^\/programs\/([a-z]+)\/(update|rollback)$/.exec(url.pathname);
  const folders = isFolders(req.method, url.pathname);
  const option = /^\/options\/([a-z]+)$/.exec(url.pathname)?.[1];
  const copies = req.method === "PUT" && url.pathname === "/backup-copy";
  const move = isMove(req.method, url.pathname);
  const known = folders || move || copies || (req.method === "GET" && url.pathname === "/options") || (req.method === "POST" && Object.hasOwn(OPTIONS, option || "")) || (req.method === "GET" && ["/versions", "/programs"].includes(url.pathname))
    || (url.pathname === "/update" && ["GET", "POST"].includes(req.method)) || (req.method === "POST" && program);
  if (!known) throw new HttpError(404, "Adresse inconnue.");
  await admin(req);
  if (folders) return foldersRoute(req, url);
  if (move) return moveRoute(req, url);
  if (copies) return copiesRoute(req);
  if (url.pathname === "/options") return optionsView();
  if (option) return optionRoute(req, option);
  if (url.pathname === "/versions") return { versions: await versions() };
  if (url.pathname === "/programs") return { programs: await programsView(), run: await status() };
  if (program) return programRoute(req, program[1], program[2]);
  const install = existsSync("/kino/.git") ? "git" : "zip";
  if (req.method === "GET") return { install, installed: installed(), run: await status() };
  const body = await readBody(req);
  const asked = body?.programs === true ? PROGRAMS : body?.version ?? null;
  if (asked !== null && asked !== PROGRAMS && (typeof asked !== "string" || !VERSION.test(asked) || !(await versions()).includes(asked))) {
    throw new HttpError(400, "Cette version n’est pas publiée.");
  }
  await launch(asked || "latest", (plan, programs) => runSpec(plan, IMAGE, asked, programs));
  return { install, installed: installed(), run: await status() };
}

function send(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  try {
    send(res, 200, { ok: true, data: await route(req, new URL(req.url, "http://updater")) });
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { ok: false, error: err.message });
    console.error(`updater: ${req.method} ${req.url?.split("?")[0]}: ${err.code || err.message}`);
    const noDocker = err.code === "ENOENT" || err.code === "EACCES" || err.code === "ECONNREFUSED";
    send(res, noDocker ? 503 : 500, { ok: false, error: noDocker
      ? "Le service de mise à jour n’a pas accès à Docker."
      : "Le service de mise à jour a rencontré un problème. Réessaie dans un instant." });
  }
});

// Newer versions: the registries are asked for the digest of each program's tag (Docker's distribution
// endpoint, no download), at start and every 12 hours. The page compares it with the installed image.
let latest = { at: null, digests: {}, versions: {} };
let checking = false;
const CHECK_TICK_MS = 15 * 60_000;
const FIRST_CHECK_MS = 60_000;

async function checkNewer() {
  if (checking || !checkDue(latest.at)) return;
  checking = true;
  try {
    const programs = (await installedPrograms(await currentPlan())).filter((p) => !isPinned(p.key));
    const refs = [...new Set(programs.map((p) => p.image))];
    const digests = {};
    for (const ref of refs) {
      const res = await docker("GET", `/distribution/${encodeURIComponent(ref)}/json`).catch(() => null);
      const digest = res?.status === 200 ? JSON.parse(res.body.toString("utf8"))?.Descriptor?.digest : null;
      if (/^sha256:[0-9a-f]{64}$/.test(digest || "")) digests[ref] = digest;
    }
    // Nobody answered (no Internet?): try again at the next tick rather than in 12 hours.
    if (refs.length && !Object.keys(digests).length) throw new Error("no registry answered");
    // For each newer one, its version number, read from the registry's description of it (a few kilobytes).
    const versions = {};
    for (const p of programs) {
      if (versions[p.image] === undefined && isNewer(p.image, { RepoDigests: p.repoDigests }, digests[p.image] || null)) {
        versions[p.image] = await remoteVersion(p.image, p.platform);
      }
    }
    latest = { at: new Date().toISOString(), digests, versions };
    console.log(`updater: newer versions checked (${Object.keys(digests).length}/${refs.length} answered)`);
  } catch (err) {
    console.error(`updater: could not check for newer versions (${err.code || err.message})`);
  } finally {
    checking = false;
  }
}

const WAKE_MS = 60_000;
let woken = "";   // the failed move already looked after: what the owner stops later stays stopped

/** After a move cut short, the programs it had stopped start again. Tried again until Docker accepts. */
async function wakeDownloads() {
  try {
    const run = await status();
    if (run.state !== "failed" || run.target !== MOVE || woken === run.startedAt) return;
    const { project } = await currentPlan();
    const list = await dockerJson("GET", `/containers/json?all=1&filters=${q({ label: [`com.docker.compose.project=${project}`] })}`);
    const ids = leftStopped(run, list);
    for (const id of ids) await dockerJson("POST", `/containers/${id}/start`, undefined, [204, 304]);
    woken = run.startedAt;
    if (ids.length) console.log(`updater: ${ids.length} program(s) left stopped by a move, started again`);
  } catch (err) {
    console.error(`updater: could not start the downloads again (${err.message})`);
  }
}

server.listen(PORT, () => {
  console.log(`updater: listening on ${PORT}`);
  wakeDownloads();
  setInterval(wakeDownloads, WAKE_MS).unref();
  setTimeout(checkNewer, FIRST_CHECK_MS).unref();
  setInterval(checkNewer, Math.min(CHECK_TICK_MS, CHECK_EVERY_MS)).unref();
});
