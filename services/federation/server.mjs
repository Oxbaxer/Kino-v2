// Kino federation: links this Kino to others (docs/FEDERATION-PROTOCOL.md). Optional, turned on in Administration › Fédération. Node 24, no dependency.
// Two ports, so that nothing meant for the administrator can be asked from outside:
//   8095, behind kino-web at /federation-api/ (administrators only, X-Kino-Token)
//     GET    /health
//     GET    /federation                         our name, our federations, their members, the libraries
//     PUT    /federation/name {name}             the name the other Kinos see
//     POST   /federation/groups {name, libraries}   creates one
//     POST   /federation/look {link}             what a link leads to
//     POST   /federation/join {link, libraries}
//     POST   /federation/check                   brings the lists up to date and asks each member whether it answers
//     PUT    /federation/groups/:id {libraries?, paused?}   what is lent; paused: nothing for now
//     DELETE /federation/groups/:id              leaves it (its creator closes it for everyone)
//     POST   /federation/groups/:id/invites {one}   a link, for one Kino or for several; DELETE …/invites/:invite
//     POST   /federation/groups/:id/members/:kino/(accept|refuse|exclude)   its creator only
//     PUT    /federation/blocked/:kino {on}      nothing more from that Kino, in any federation
//   8097, the door, behind kino-web at /federation/v1: signed messages of other Kinos (hub.mjs, receive)
// The identity and the lists are in one file, readable by root only. Losing it means joining again.
import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createAdminGate } from "../keys/auth.mjs";
import { HttpError } from "../keys/lib.mjs";
import { createReader, effectiveEnv } from "../keys/stored.mjs";
import { cleanAddress } from "./groups.mjs";
import { createHub, newState } from "./hub.mjs";
import { soundIdentity } from "./identity.mjs";
import { createShared } from "./shared.mjs";
import { BODY_MAX, send } from "./wire.mjs";

const KINO_URL = (process.env.KINO_URL || "http://kino:8096").replace(/\/+$/, "");
const FILE = path.join(process.env.FEDERATION_DIR || "/data", "federation.json");
const LOCAL = process.env.KINO_FEDERATION_LOCAL === "yes";   // trials between containers only: http and private addresses
const DUCK = process.env.KINO_DUCKDNS_NAME || "";
const ADDRESS = cleanAddress(process.env.KINO_FEDERATION_ADDRESS || (DUCK ? `https://${DUCK}.duckdns.org` : ""), LOCAL);
const REFRESH_MS = 10 * 60_000;
const WAITING_MS = 60_000;
const ADMIN_BODY = 16_384;

// ---------- Storage: one JSON file, written whole, one write at a time ----------

let writing = Promise.resolve();
function save(state) {
  const text = JSON.stringify(state);
  const run = writing.catch(() => {}).then(async () => {
    await writeFile(`${FILE}.tmp`, text, { mode: 0o600 });
    await rename(`${FILE}.tmp`, FILE);
  });
  writing = run;
  run.catch((err) => console.error(`federation: not saved (${err.code || err.message})`));
  return run;
}

/** What was kept. A file that cannot be read stops the service: writing over it would lose this Kino's identity. */
async function load() {
  let text;
  try { text = await readFile(FILE, "utf8"); } catch (err) {
    if (err.code !== "ENOENT") throw err;
    const state = newState();
    await save(state);
    return state;
  }
  const state = JSON.parse(text);
  if (!soundIdentity(state.identity) || !Array.isArray(state.groups) || !Array.isArray(state.blocked)) throw new Error("the file is not whole");
  return state;
}

// ---------- HTTP ----------

async function body(req, max) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new HttpError(413, "Demande trop longue.");
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") ?? {}; } catch { throw new HttpError(400, "Demande illisible."); }
}

function reply(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

await mkdir(path.dirname(FILE), { recursive: true });
const readKeys = createReader();
const shared = createShared({ kinoUrl: KINO_URL, apiKey: () => effectiveEnv(process.env, readKeys()).KINO_API_KEY || "" });
const hub = createHub({ state: await load(), save, send, shared, address: ADDRESS, local: LOCAL });
const admin = createAdminGate({ kinoUrl: KINO_URL, refused: "Seuls les administrateurs règlent la fédération." });

async function route(req, url) {
  const { method } = req;
  if (method === "GET" && url.pathname === "/health") return { up: true };
  const [root, what, id, part, who, verb, ...rest] = url.pathname.split("/").filter(Boolean);
  if (root !== "federation" || rest.length) throw new HttpError(404, "Adresse inconnue.");
  await admin(req);
  const asked = `${method} ${[what, id && ":id", part, who && ":who", verb].filter(Boolean).join("/")}`;
  const input = method === "GET" ? {} : await body(req, ADMIN_BODY);
  const actions = {
    "GET ": () => null,
    "PUT name": () => hub.rename(input.name),
    "POST groups": () => hub.create(input.name, input.libraries),
    "POST look": () => hub.look(input.link),
    "POST join": () => hub.join(input.link, input.libraries),
    "POST check": () => hub.check(),
    "PUT groups/:id": () => hub.settle(id, input),
    "DELETE groups/:id": () => hub.leave(id),
    "POST groups/:id/invites": () => hub.invite(id, input.one),
    "DELETE groups/:id/invites/:who": () => hub.cancelInvite(id, who),
    "POST groups/:id/members/:who/accept": () => hub.decide(id, who, "accept"),
    "POST groups/:id/members/:who/refuse": () => hub.decide(id, who, "refuse"),
    "POST groups/:id/members/:who/exclude": () => hub.decide(id, who, "exclude"),
    "PUT blocked/:id": () => hub.block(id, input.on === true),
  };
  if (!Object.hasOwn(actions, asked)) throw new HttpError(404, "Adresse inconnue.");
  const made = await actions[asked]();
  return asked === "POST look" ? made : { ...(await hub.view()), made: made ?? null };
}

createServer(async (req, res) => {
  try {
    reply(res, 200, { ok: true, data: await route(req, new URL(req.url, "http://federation")) });
  } catch (err) {
    if (err instanceof HttpError) return reply(res, err.status, { ok: false, error: err.message });
    console.error(`federation: ${req.method} ${req.url?.split("?")[0]}: ${err.message}`);
    reply(res, 500, { ok: false, error: "Le service de la fédération a rencontré un problème. Réessaie dans un instant." });
  }
}).listen(Number(process.env.FEDERATION_PORT) || 8095);

createServer(async (req, res) => {
  try {
    if (req.method !== "POST" || req.url !== "/v1") return reply(res, 404, null);
    const { code, body: answer } = await hub.receive(await body(req, BODY_MAX));
    reply(res, code, answer);
  } catch (err) {
    if (!(err instanceof HttpError)) console.error(`federation: door: ${err.message}`);
    reply(res, err instanceof HttpError ? err.status : 500, null);
  }
}).listen(Number(process.env.FEDERATION_DOOR_PORT) || 8097);

console.log(`federation: ready, ${ADDRESS ? "with" : "without"} an address on the Internet`);
const quiet = (work) => work().catch((err) => console.error(`federation: ${err.message}`));
await quiet(hub.start);
await quiet(hub.refreshAll);
setInterval(() => quiet(hub.refreshAll), REFRESH_MS);
setInterval(() => { if (hub.waitsFor()) quiet(hub.refreshAll); }, WAITING_MS);
