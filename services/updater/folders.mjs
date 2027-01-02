// Kino updater, the folders of this computer shown to Kino from Administration › Médiathèques (no .env to edit): what may be
// browsed and added, the Compose file that holds them (installation/compose.dossiers.yaml) and the job that applies it.
// Every folder is given to the server read-only, under /dossiers. System folders, hidden ones and Kino's own are refused.
// Once the owner allows it (`write` on each folder), the programs that file downloads may write there too, at the same path.
import { createHash } from "node:crypto";
import { hostPath } from "./lib.mjs";

export const MOVE = "move";                             // a folder going to another disk (move.mjs)
export const MOVE_CLEAN = "clean";                      // the old one erased, later, when the owner says so
export const COPIER = "kino-transfert";                 // the container that copies (transfer.mjs): stopping it stops the move
export const FOLDERS = "folders";                       // the target of this job, in « kino.version »
export const FOLDERS_FILE = "compose.dossiers.yaml";
const SHARE_LABEL = "kino.downloads";                   // the same, for the folder of the downloads (their owner's choice)
const TEMP_LABEL = "kino.temp";                         // the same, for the files being downloaded, on a faster disk
export const LABEL = "kino.folders";                    // on the server's container: what it was started with
const ROOT = "/dossiers";
export const FILERS = ["radarr", "sonarr", "kino-requests"];   // compose.downloads.yaml: what files a finished download
const MAX_FOLDERS = 20;
const NAME_MAX = 60;

const SYSTEM = {
  windows: new Set(["windows", "program files", "program files (x86)", "programdata", "recovery", "system volume information", "perflogs", "documents and settings", "msocache"]),
  mac: new Set(),
  linux: new Set(["bin", "boot", "dev", "etc", "lib", "lib32", "lib64", "libx32", "lost+found", "proc", "root", "run", "sbin", "snap", "sys", "tmp", "usr", "var"]),
};
const PRIVATE = { windows: new Set(["appdata"]), mac: new Set(["library"]), linux: new Set() };
const HOMES = { windows: "users", mac: "users", linux: "home" };

const DESKTOP = /^\/run\/desktop\/mnt\/host\/([a-z])(\/.*)?$/;   // a Windows drive, as Docker Desktop's containers name it

/**
 * Which kind of computer Kino runs on, from the folder Docker Compose was started in: typed on Windows (« C:\… »), or, once
 * the updater started Kino again from its container, the same folder under Docker Desktop's own name.
 */
export function systemOf(dir) {
  if (/^[A-Za-z]:[\\/]/.test(String(dir)) || DESKTOP.test(String(dir))) return "windows";
  return /^\/(?:Users|Volumes)\//.test(String(dir)) ? "mac" : "linux";
}

/**
 * A folder path as the page writes it (« D:/Films », « /volume1/video ») cut into its parts; null when it may not even be
 * looked into. '' is the list of disks.
 */
export function partsOf(system, path) {
  if (typeof path !== "string" || path.length > 1000 || /[\u0000-\u001f\\]/.test(path)) return null;
  if (path === "") return [];
  let rest = path;
  const parts = [];
  if (system === "windows") {
    const drive = /^([A-Za-z]):(?:\/|$)/.exec(path);
    if (!drive) return null;
    parts.push(`${drive[1].toUpperCase()}:`);
    rest = path.slice(2);
  } else if (!path.startsWith("/")) return null;
  const names = rest.split("/").filter(Boolean);
  if (names.some((n) => /^[.$@#]|:/.test(n) || PRIVATE[system].has(n.toLowerCase()))) return null;
  if (names[0] && SYSTEM[system].has(names[0].toLowerCase())) return null;
  if (system === "mac" && names[0] && !["Users", "Volumes"].includes(names[0])) return null;
  return [...parts, ...names];
}

/** The parts of a path, written again. */
export const pathOf = (system, parts) => (system === "windows"
  ? parts.length === 1 ? `${parts[0]}/` : parts.join("/")
  : `/${parts.join("/")}`);

const same = (system, a, b) => (system === "linux" ? a === b : a.toLowerCase() === b.toLowerCase());
export const within = (system, parts, parent) => parent.length <= parts.length && parent.every((p, i) => same(system, p, parts[i]));

/** Whether a folder may be given to Kino whole: not a system disk, everyone's home, nor Kino's own folder (or one around it). */
export function mayAdd(system, parts, kinoDir) {
  if (!parts?.length) return false;
  const names = system === "windows" ? parts.slice(1) : parts;
  if (!names.length && parts[0] === "C:") return false;
  if (names[0]?.toLowerCase() === HOMES[system] && names.length < 3) return false;
  if (system === "mac" && names.length < 2) return false;
  const kino = String(kinoDir).replace(/\\/g, "/").split("/").filter(Boolean);
  return !within(system, kino, parts) && !within(system, parts, kino);
}

/** The path Docker knows this folder by. */
export const sourceOf = (system, path) => (system === "windows" ? hostPath(path) : path);

/** A path Docker gives back, as the page writes it (the main library's). */
export function shownPath(system, source) {
  const s = String(source || "").replace(/\\/g, "/");
  const drive = system === "windows" ? DESKTOP.exec(s) : null;
  return drive ? `${drive[1].toUpperCase()}:${drive[2] || "/"}` : s;
}

/** Kino's own folder, the one around installation/, as the page writes it. */
export const kinoDirOf = (system, dir) => shownPath(system, dir).replace(/\/+[^/]+\/*$/, "");

/** What is given now, from the server's container: { main, folders: [{ name, path, write?, at? }] }; at: where it was in the main folder, before it went elsewhere. */
export function givenOf(system, inspect) {
  let folders = [];
  try { folders = JSON.parse(inspect?.Config?.Labels?.[LABEL] || "[]"); } catch { folders = []; }
  const main = (inspect?.Mounts || []).find((m) => m.Destination === "/media");
  return {
    main: main ? shownPath(system, main.Source) : null,
    share: inspect?.Config?.Labels?.[SHARE_LABEL] || null,
    temp: inspect?.Config?.Labels?.[TEMP_LABEL] || null,
    folders: (Array.isArray(folders) ? folders : []).filter((f) => typeof f?.name === "string" && typeof f?.path === "string"),
  };
}

/** Where Kino already sees a folder (inside the main library or a folder given before), or null. */
export function alreadySeen(system, parts, given) {
  const all = [...(given.main ? [{ path: given.main, target: "/media" }] : []), ...given.folders.map((f) => ({ path: f.path, target: targetOf(f.name) }))];
  for (const { path, target } of all) {
    const base = partsOf(system, path);
    if (base?.length && within(system, parts, base)) return [target, ...parts.slice(base.length)].join("/");
  }
  return null;
}

/** Kino's folder for the downloads, inside the one the owner chose (itself when it is that folder already). */
export const shareIn = (path) => (path.split("/").pop() === SHARE_NAME ? path : `${path.replace(/\/$/, "")}/${SHARE_NAME}`);
/** Where the downloads are now: the folder chosen, else the one inside the main folder. */
export const shareOf = (given) => given.share || (given.main ? `${given.main.replace(/\/$/, "")}/Telechargements` : null);

const TEMP_NAME = "Kino-En-cours";
/** Kino's folder for the files being downloaded, inside the one chosen on a fast disk. */
export const tempIn = (path) => (path.split("/").pop() === TEMP_NAME ? path : `${path.replace(/\/$/, "")}/${TEMP_NAME}`);
/** Where they are otherwise: inside the folder of the downloads (services/requests/link.mjs). */
export const tempHome = (given) => (shareOf(given) ? `${shareOf(given)}/en-cours` : null);

export const targetOf = (name) => `${ROOT}/${name}`;

/** The name a folder takes inside Kino: its own, or « Disque D », with a number when it is taken. */
export function nameFor(parts, taken) {
  const last = parts[parts.length - 1];
  const base = (/^[A-Z]:$/.test(last) ? `Disque ${last[0]}` : last).replace(/[:"'`$\\]/g, "").trim().slice(0, NAME_MAX) || "Dossier";
  const used = new Set(taken.map((n) => n.toLowerCase()));
  let name = base;
  for (let i = 2; used.has(name.toLowerCase()); i += 1) name = `${base} ${i}`;
  return name;
}

/** The name of a folder the libraries already look in (Kino came from another computer), given back as it was; null when it cannot be. */
export function nameAgain(name, taken) {
  if (typeof name !== "string" || !name.trim() || name.length > NAME_MAX + 5 || /^\.|[/\\:"'`$\u0000-\u001f]/.test(name)) return null;
  return taken.some((n) => n.toLowerCase() === name.toLowerCase()) ? null : name;
}

export const isFull = (folders) => folders.length >= MAX_FOLDERS;

export const SHARERS = ["qbittorrent", ...FILERS];                    // what reads or writes the files being downloaded and shared
const TEMP_USERS = ["qbittorrent", "kino-requests"];
const SHARE_TARGET = "/media/Telechargements";                 // where those programs see them, wherever they are
const SHARE_NAME = "Kino-Telechargements";                     // Kino's own folder inside the one chosen: nothing else is touched

/** The same folders, open or closed to downloads. */
export const withWrite = (folders, write) => folders.map(({ write: _, ...f }) => (write ? { ...f, write: true } : f));

/**
 * compose.dossiers.yaml. `downloads`: whether compose.downloads.yaml is on; its programs may only be named here with it, so
 * options.mjs writes this file again when that option changes. create_host_path: Kino still starts when a disk is unplugged, with that folder empty.
 * JSON, which Compose reads as YAML, so no name can change its meaning.
 */
export function composeOf(system, folders, downloads = false, share = null, temp = null) {
  const plain = (s) => s.replace(/\$/g, "$$$$");
  const mount = (path, target, readOnly) => ({ type: "bind", source: plain(sourceOf(system, path)), target: plain(target), read_only: readOnly, bind: { create_host_path: true } });
  const mounts = (list, readOnly) => list.map((f) => mount(f.path, targetOf(f.name), readOnly));
  const open = mounts(folders.filter((f) => f.write), false);
  // Out of the main folder since (move.mjs): these programs, which may know it there, still find it at its old place. Never for the server: its
  // main folder is read-only, and it would not start once the old place is gone.
  open.push(...folders.filter((f) => f.at).map((f) => mount(f.path, `/media/${f.at}`, false)));
  const shared = share ? [mount(share, SHARE_TARGET, false)] : [];
  // Only the program that writes them, and the one that watches the room left there.
  const fast = temp ? [mount(temp, `${SHARE_TARGET}/en-cours`, false)] : [];
  const needs = SHARERS.map((s) => [s, [...shared, ...(FILERS.includes(s) ? open : []), ...(TEMP_USERS.includes(s) ? fast : [])]]).filter(([, volumes]) => downloads && volumes.length);
  return `# Written by Kino (Administration > Mediatheques): the folders of this computer it may read. Change them there.\n${JSON.stringify({
    services: {
      kino: {
        labels: { [LABEL]: plain(JSON.stringify(folders)), ...(share ? { [SHARE_LABEL]: plain(share) } : {}), ...(temp ? { [TEMP_LABEL]: plain(temp) } : {}) },
        volumes: mounts(folders, true),
      },
      ...Object.fromEntries(needs.map(([s, volumes]) => [s, { volumes }])),
    },
  }, null, 2)}\n`;
}

/** Kino's optional parts (options.mjs): once .env names the files, it alone says which are on. */
const OPTION_FILES = ["compose.downloads.yaml", "compose.remote.yaml", "compose.nvidia.yaml", "compose.intel.yaml", "compose.federation.yaml"];

/** Shell, run inside installation/: the added folders and the options stay in every later update, whatever files Kino was first started with. */
export const WITH_FOLDERS = `if [ -f ${FOLDERS_FILE} ]; then
  case ":$COMPOSE_FILE:" in
    *${FOLDERS_FILE}:*) ;;
    *) export COMPOSE_FILE="$COMPOSE_FILE:$KINO_DIR/installation/${FOLDERS_FILE}" ;;
  esac
fi
chosen=$(grep '^COMPOSE_FILE=' .env 2>/dev/null | tail -n 1)
if [ -n "$chosen" ]; then
  for o in ${OPTION_FILES.join(" ")}; do
    left=$(printf '%s\\n' "$COMPOSE_FILE" | tr ':' '\\n' | grep -v "/$o\$" | tr '\\n' ':')
    left="\${left%:}"
    case "$chosen" in *"$o"*) [ ! -f "$o" ] || left="$left:$KINO_DIR/installation/$o" ;; esac
    export COMPOSE_FILE="$left"
  done
fi`;

/**
 * Writes the file, names it in .env (COMPOSE_FILE) so that « docker compose up -d » typed by hand reads it too, then starts the
 * server again with it, and the programs that file downloads (KINO_FILERS) when they see these folders or did.
 * A folder that moves (KINO_MOVE, move.mjs) is copied first, while everything runs; its old place keeps its files. Anything that fails puts both files back and starts the server as it was. .env is never printed.
 */
export function foldersScript() {
  return `set -u
umask 077
fail() { echo "KINO_FAIL $1"; exit 1; }
cd "$KINO_DIR/installation" || fail copy
f=${FOLDERS_FILE}
undo() {
  if [ -f /tmp/folders.old ]; then cat /tmp/folders.old > "$f"; else rm -f "$f"; fi
  if [ -f /tmp/env.old ]; then cat /tmp/env.old > .env; else rm -f .env; fi
}
# a file made here belongs to whoever owns the folder, not to root
owned() { chown "$(stat -c %u:%g .)" "$1" 2>/dev/null || true; }
before="$COMPOSE_FILE"
again() { [ "$KINO_MOVE" != yes ] || [ -z "$KINO_FILERS" ] || timeout 120 docker compose start $KINO_FILERS >/dev/null 2>&1; }
# The copy: twice, the second time with what writes there stopped. Nothing of Kino has changed until both are done and checked.
copier() {
  docker rm -f ${COPIER} >/dev/null 2>&1
  docker run --rm --name ${COPIER} --network none --pull never --volumes-from "$(hostname)" -e KINO_WHAT --entrypoint node "$KINO_NODE" "$KINO_DIR/services/updater/transfer.mjs" "$1"
}
if [ "$KINO_MOVE" = yes ]; then
${WITH_FOLDERS}
  echo "KINO_STEP move"
  # files being downloaded change all the time: copied once, when nothing writes in them any more
  [ "$KINO_ONCE" = yes ] || copier copy || { [ $? -lt 128 ] || fail stopped; exit 1; }
  echo "KINO_STEP finish"
  # a disk too busy can freeze Docker here: nothing is copied then, and server.mjs starts these programs again
  [ -z "$KINO_FILERS" ] || timeout 300 docker compose stop $KINO_FILERS >/dev/null 2>&1 || { again; fail stuck; }
  copier last || { code=$?; again; [ $code -lt 128 ] || fail stopped; exit 1; }
  # the server never takes a film being downloaded for one of the library's
  [ "$KINO_SHARE" != yes ] || [ -f /to/.ignore ] || : > /to/.ignore
  export COMPOSE_FILE="$before"
fi
echo "KINO_STEP files"
[ -f "$f" ] && cp "$f" /tmp/folders.old
[ -f .env ] && cp .env /tmp/env.old
printf '%s' "$KINO_FOLDERS" > "$f" && chmod 644 "$f" || { undo; again; fail copy; }
owned "$f"
cr=$(printf '\\r')
line=$(grep '^COMPOSE_FILE=' .env 2>/dev/null | tail -n 1 | tr -d "\\"' $cr")
value="\${line#COMPOSE_FILE=}"
case "$value" in
  *"$f"*) ;;
  "")
    { [ -f .env ] && grep -v '^COMPOSE_FILE=' .env; } > /tmp/env.new
    [ -s /tmp/env.new ] && [ -n "$(tail -c 1 /tmp/env.new)" ] && echo >> /tmp/env.new
    printf 'COMPOSE_FILE=%s%s%s\\n' "$KINO_FILES" "$KINO_SEP" "$f" >> /tmp/env.new
    cat /tmp/env.new > .env || { undo; again; fail copy; }
    [ -f /tmp/env.old ] || owned .env ;;
  *)
    sep="$KINO_SEP"
    case "$value" in *";"*) sep=";" ;; *.yaml:*|*.yml:*) sep=":" ;; esac
    awk -v new="COMPOSE_FILE=$value$sep$f" '/^COMPOSE_FILE=/ { print new; next } { print }' .env > /tmp/env.new && cat /tmp/env.new > .env || { undo; again; fail copy; } ;;
esac
# Kino's main folder, when it is the one that moved
if [ -n "$KINO_MAIN" ]; then
  grep -v '^KINO_MEDIA=' .env > /tmp/env.new
  [ -n "$(tail -c 1 /tmp/env.new)" ] && echo >> /tmp/env.new
  printf '%s\\n' "$KINO_MAIN" >> /tmp/env.new
  cat /tmp/env.new > .env || { undo; again; fail copy; }
fi
${WITH_FOLDERS}
docker compose config -q 2>/dev/null || { undo; again; fail copy; }
echo "KINO_STEP start"
if ! docker compose up -d --no-deps --pull never kino $KINO_FILERS; then
  undo
  [ -f "$f" ] || export COMPOSE_FILE="$before"
  docker compose up -d --no-deps --pull never kino $KINO_FILERS
  fail start
fi
[ "$KINO_MOVE" != yes ] || copier done || true
echo "KINO_DONE"
`;
}

/** Compose files as written in .env: a plain name for those in installation/, the whole path for another. */
export function filesLine(labels, separator) {
  const dir = String(labels["com.docker.compose.project.working_dir"] || "").replace(/\\/g, "/").replace(/\/+$/, "");
  const files = String(labels["com.docker.compose.project.config_files"] || "").split(",").map((f) => f.trim().replace(/\\/g, "/")).filter(Boolean)
    .map((f) => (f.toLowerCase().startsWith(`${dir.toLowerCase()}/`) ? f.slice(dir.length + 1) : f)).filter((f) => f !== FOLDERS_FILE);
  return (files.length ? files : ["compose.yaml"]).join(separator);
}

/** The container that applies a list of folders (Docker Engine API body). labels: those of the server's container; downloads: whether they are on;
 * share: the folder of the downloads, when chosen; temp: that of the files being downloaded, on a fast disk; move: { what, from, to, skip, main } when one changes disk (move.mjs); node: the image that copies. */
export function foldersSpec(plan, image, labels, system, folders, { downloads = false, share = null, temp = null, move = null, node = "" } = {}) {
  const separator = system === "windows" ? ";" : ":";
  return {
    Image: image,
    Cmd: ["sh", "-c", foldersScript()],
    WorkingDir: plan.root,
    Env: [`KINO_DIR=${plan.root}`, `COMPOSE_PROJECT_NAME=${plan.project}`, `COMPOSE_FILE=${plan.files.join(":")}`,
      `KINO_FOLDERS=${composeOf(system, folders, downloads, share, temp)}`, `KINO_FILERS=${downloads ? SHARERS.join(" ") : ""}`,
      `KINO_MOVE=${move ? "yes" : ""}`, `KINO_SHARE=${move?.what === "downloads" ? "yes" : ""}`, `KINO_ONCE=${move?.what === "temp" ? "yes" : ""}`, `KINO_MAIN=${(move?.main || "").trim()}`, `KINO_NODE=${node}`,
      `KINO_WHAT=${move ? JSON.stringify({ what: move.what, from: move.from, to: move.to, skip: move.skip || [] }) : ""}`, `KINO_FILES=${filesLine(labels, separator)}`, `KINO_SEP=${separator}`],
    Labels: { "kino.update": "1", "kino.version": move ? MOVE : FOLDERS, ...(move ? { "kino.move": JSON.stringify({ what: move.what, from: move.from, to: move.to }) } : {}) },
    HostConfig: {
      Binds: ["/var/run/docker.sock:/var/run/docker.sock", `${plan.root}:${plan.root}`],
      Mounts: move ? [["from", "/from"], ["to", "/to"]].map(([k, Target]) => ({ Type: "bind", Source: sourceOf(system, move[k]), Target, BindOptions: { CreateMountpoint: true } })) : [],
    },
  };
}

// Walks down from the mounted disks, each name read from its parent (never a link), then lists the folders there.
const LOOK = `const fs=require("fs");let at="/h";const dirs=()=>fs.readdirSync(at,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name);
try{for(const p of JSON.parse(process.env.PARTS)){const n=dirs().find(d=>d===p);if(n===undefined){console.log("null");process.exit(0);}at+="/"+n;}
console.log(JSON.stringify(dirs().slice(0,2000)));}catch{console.log("null");}`;

// The same walk: "free" for a folder that is not there, empty, or our unfinished copy of SOURCE (transfer.mjs MARK); else "taken".
const FREE = `const fs=require("fs");let at="/h";const say=(x)=>{console.log(JSON.stringify(x));process.exit(0);};
try{for(const p of JSON.parse(process.env.PARTS)){const all=fs.readdirSync(at,{withFileTypes:true});const d=all.find(d=>d.name===p)||process.env.ANY_CASE&&all.find(d=>d.name.toLowerCase()===p.toLowerCase());if(!d)say("free");if(!d.isDirectory())say("taken");at+="/"+d.name;}
const names=fs.readdirSync(at).filter(n=>!/^(\\$RECYCLE\\.BIN|System Volume Information|lost\\+found|\\.Trash.*|@eaDir|#recycle|\\.ignore)$/i.test(n));
if(!names.length)say("free");say(names.includes(".kino-transfert")&&fs.readFileSync(at+"/.kino-transfert","utf8").split("\\n")[0]===JSON.stringify(process.env.SOURCE)?"free":"taken");}catch{say("taken");}`;

/** The short-lived container that lists the folders inside one folder: no network, disks read-only, nothing else in it. source: says instead whether a copy of it may go there. */
export function lookSpec(system, image, parts, source = "") {
  const windows = system === "windows";
  const [first, ...rest] = parts;
  return {
    Image: image,
    Entrypoint: ["node", "-e", source ? FREE : LOOK],
    Cmd: [],
    Env: [`PARTS=${JSON.stringify(windows && first ? [first[0].toLowerCase(), ...rest] : system === "mac" ? rest : parts)}`, ...(source ? [`SOURCE=${source}`, `ANY_CASE=${system === "linux" ? "" : "yes"}`] : [])],
    Labels: { "kino.look": "1" },
    NetworkDisabled: true,
    HostConfig: {
      Binds: [`${windows ? "/run/desktop/mnt/host" : system === "mac" ? `/${first}` : "/"}:/h:ro`],
      NetworkMode: "none", ReadonlyRootfs: true, CapDrop: ["ALL"], CapAdd: ["DAC_READ_SEARCH"], SecurityOpt: ["no-new-privileges"],
    },
  };
}

/** The folders to show inside one: [{ name, path, add }], those one may not look into left out. */
export function entriesOf(system, parts, names, kinoDir) {
  const drives = system === "windows" && !parts.length;
  return names.filter((n) => !drives || /^[a-z]$/.test(n))
    .map((n) => [...parts, drives ? `${n.toUpperCase()}:` : n])
    .map((p) => ({ name: p[p.length - 1], path: pathOf(system, p), parts: p }))
    .filter((e) => partsOf(system, e.path))
    .map(({ name, path, parts: p }) => ({ name, path, add: mayAdd(system, p, kinoDir) }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }));
}

/** A name for the short-lived container: one per look, never one of Kino's. */
export const lookName = (seed) => `kino-look-${createHash("sha256").update(String(seed)).digest("hex").slice(0, 12)}`;
