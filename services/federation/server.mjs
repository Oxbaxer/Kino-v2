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
//     PUT    /federation/people {people}         the accounts that see the titles of the others
//     and for the people of this Kino, each within the limits of its account (readers.mjs):
//     GET    /shared                             { on }: whether this account sees the titles of the others
//     GET    /shared/recent, /shared/titles?kind&genre&show&sort&q&from, /shared/title/:kino/:id
//     GET    /shared/started                     what this person can go on with
//     POST   /shared/play {kino, id, episode?, screen, …}, /shared/beat {play, at, over?}, /shared/seen {kino, id, list, on}   (watch.mjs)
//     GET    /picture/:n/(poster|back)/:tag?k=   a picture; its address is the key
//   8097, the door, behind kino-web at /federation/v1: signed messages of other Kinos (hub.mjs, receive)
//   8098, for nginx alone, never reachable from outside: where a piece of a film comes from (GET /watch), where it is here (GET /lend), and the
//     lists of pieces (GET /list). nginx carries the film itself.
// The identity and the lists are in one file, readable by root only. Losing it means joining again. Where each person is in the titles of the
// others is in another (watch.db). The titles are in a third (catalog.db) and the pictures in a folder: both can be lost, they are fetched again.
import { createServer } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createAdminGate } from "../keys/auth.mjs";
import { HttpError } from "../keys/lib.mjs";
import { createReader, effectiveEnv } from "../keys/stored.mjs";
import { cleanAddress } from "./groups.mjs";
import { createCatalog } from "./catalog.mjs";
import { createExchange } from "./exchange.mjs";
import { createHub, newState } from "./hub.mjs";
import { soundIdentity } from "./identity.mjs";
import { createLender } from "./lend.mjs";
import { createMarks, settleMarks } from "./marks.mjs";
import { createReaders } from "./readers.mjs";
import { createShared } from "./shared.mjs";
import { createWatch } from "./watch.mjs";
import { BODY_MAX, fetchList, placeOf, send } from "./wire.mjs";

const KINO_URL = (process.env.KINO_URL || "http://kino:8096").replace(/\/+$/, "");
const FILE = path.join(process.env.FEDERATION_DIR || "/data", "federation.json");
const LOCAL = process.env.KINO_FEDERATION_LOCAL === "yes";   // trials between containers only: http and private addresses
const DUCK = process.env.KINO_DUCKDNS_NAME || "";
const ADDRESS = cleanAddress(process.env.KINO_FEDERATION_ADDRESS || (DUCK ? `https://${DUCK}.duckdns.org` : ""), LOCAL);
const ASKING_MS = 2 * 60_000;
const REFRESH_MS = 10 * 60_000;
const WAITING_MS = 60_000;
const ADMIN_BODY = 16_384;
const SCREEN_BODY = 65_536;

// ---------- Storage: one JSON file, written whole, one write at a time ----------

let writing = Promise.resolve();
let changed = () => {};   // once started: the titles follow the lists of members
function save(state) {
  const text = JSON.stringify(state);
  const run = writing.catch(() => {}).then(async () => {
    await writeFile(`${FILE}.tmp`, text, { mode: 0o600 });
    await rename(`${FILE}.tmp`, FILE);
  });
  writing = run;
  changed();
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
const catalog = createCatalog(path.join(path.dirname(FILE), "catalog.db"));
const marks = createMarks(path.join(path.dirname(FILE), "watch.db"));
const hub = createHub({ state: await load(), save, send, shared, catalog, lender: () => lender, onFresh: (kino, fed) => { exchange.fresh(kino, fed); quiet(() => watch.fresh(kino)); }, address: ADDRESS, local: LOCAL });
const lender = createLender({ shared, lends: hub.lendsTo });
const exchange = createExchange({ hub, catalog, shared, dir: path.join(path.dirname(FILE), "pictures"), onScan: () => settleMarks({ marks, ours: catalog.ours, shared }) });
const watch = createWatch({ hub, catalog, marks, placeOf: (address) => placeOf(address, LOCAL), fetchList: (address, piece, ticket) => fetchList(address, piece, ticket, { local: LOCAL }) });
const readers = createReaders({ kinoUrl: KINO_URL, hub, catalog, picture: exchange.picture, watch });
// After the change itself: the hub is still holding the old lists while it saves the new ones.
changed = () => setImmediate(() => { try { exchange.follow(); } catch (err) { console.error(`federation: ${err.message}`); } });
const admin = createAdminGate({ kinoUrl: KINO_URL, refused: "Seuls les administrateurs règlent la fédération." });

async function route(req, url) {
  const { method } = req;
  if (method === "GET" && url.pathname === "/health") return { up: true };
  const [root, what, id, part, who, verb, ...rest] = url.pathname.split("/").filter(Boolean);
  if (root === "shared" && ["GET", "POST"].includes(method)) return readers.route(req, [what, id, part, who].filter(Boolean), url.searchParams, method === "POST" ? await body(req, SCREEN_BODY) : null);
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
    "POST check": async () => { await hub.check(); quiet(titles); },
    "PUT groups/:id": () => hub.settle(id, input),
    "DELETE groups/:id": () => hub.leave(id),
    "POST groups/:id/invites": () => hub.invite(id, input.one),
    "DELETE groups/:id/invites/:who": () => hub.cancelInvite(id, who),
    "POST groups/:id/members/:who/accept": () => hub.decide(id, who, "accept"),
    "POST groups/:id/members/:who/refuse": () => hub.decide(id, who, "refuse"),
    "POST groups/:id/members/:who/exclude": () => hub.decide(id, who, "exclude"),
    "PUT people": () => hub.openTo(input.people),
    "PUT blocked/:id": () => hub.block(id, input.on === true),
  };
  if (!Object.hasOwn(actions, asked)) throw new HttpError(404, "Adresse inconnue.");
  const made = await actions[asked]();
  return asked === "POST look" ? made : { ...(await hub.view()), made: made ?? null };
}

const PICTURE = /^\/picture\/(\d{1,15})\/(poster|back)\/([\w-]{1,32})$/;
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://federation");
    const asked = req.method === "GET" && PICTURE.exec(url.pathname);
    if (asked) {
      const { type, bytes } = await readers.picture(asked[1], asked[2], asked[3], url.searchParams.get("k"));
      // Made by another Kino: shown as a picture, never as anything else. Its address changes when it does.
      res.writeHead(200, { "Content-Type": type, "Content-Length": bytes.length, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, max-age=2592000, immutable" });
      return res.end(bytes);
    }
    reply(res, 200, { ok: true, data: await route(req, url) });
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

/** nginx's questions: the answer is in headers, which the page never sees. */
createServer(async (req, res) => {
  const from = (name) => String(req.headers[`x-kino-${name}`] || "");
  const say = (status, headers = {}, text = "") => { res.writeHead(status, { "Cache-Control": "no-store", ...headers }); res.end(text); };
  try {
    if (req.url === "/watch") {
      const w = await watch.check(from("play"), from("piece"));
      return say(w.status, w.status === 200 ? { "X-Kino-Far": w.url, "X-Kino-Host": w.host, "X-Kino-Ticket": w.ticket, "X-Kino-Type": w.type } : {});
    }
    if (req.url === "/lend") {
      const l = await lender.check(from("ticket"), from("piece"), from("range"));
      // auth_request only knows yes and no.
      return say(l.status === 200 ? 200 : 403, l.status === 200 ? { "X-Kino-Target": l.target, "X-Kino-Rate": String(l.rate), "X-Kino-Pass": shared.pass() } : {});
    }
    if (req.url === "/told") {
      const l = await watch.playlist(from("play"), from("piece"));
      return say(l.status, { "Content-Type": "application/vnd.apple.mpegurl" }, l.body);
    }
    if (req.url === "/list") {
      const l = await lender.playlist(from("ticket"), from("piece"));
      return say(l.status, { "Content-Type": "application/vnd.apple.mpegurl" }, l.body);
    }
    say(404);
  } catch (err) {
    console.error(`federation: ${req.url}: ${err.message}`);
    say(500);
  }
}).listen(Number(process.env.FEDERATION_NGINX_PORT) || 8098);

console.log(`federation: ready, ${ADDRESS ? "with" : "without"} an address on the Internet`);
const quiet = (work) => work().catch((err) => console.error(`federation: ${err.message}`));
await quiet(hub.start);
await quiet(hub.refreshAll);
const titles = async () => { if (!hub.links().length && !hub.waitsFor()) return; await exchange.scan(); await exchange.syncAll(); };
setInterval(() => quiet(async () => { await hub.refreshAll(); await titles(); }), REFRESH_MS);
setInterval(() => quiet(async () => { if (hub.waitsFor()) await hub.refreshAll(); await exchange.retry(); }), WAITING_MS);
// Without an address nobody can tell us that something changed: we ask more often.
if (!ADDRESS) setInterval(() => quiet(exchange.syncAll), ASKING_MS);
setInterval(() => quiet(exchange.tidy), 3_600_000);
setInterval(() => { lender.tidy(); watch.tidy(); }, WAITING_MS);
await quiet(titles);
