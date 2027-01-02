// How two Kinos talk (docs/FEDERATION-PROTOCOL.md): one address, POST /federation/v1, a signed message and a signed answer. A message names
// who it is for, when, and a number used once: it cannot be sent again, nor to another Kino. An answer names the message it answers.
import { randomBytes } from "node:crypto";
import { lookup } from "node:dns";
import { request as http } from "node:http";
import { request as https } from "node:https";
import { BlockList, isIP } from "node:net";
import { isId, open, seal } from "./identity.mjs";

export const PROTOCOL = 1;
export const BODY_MAX = 524_288;
const CLOCK_MS = 10 * 60_000;   // clocks of home devices drift
const TIMEOUT_MS = 10_000;
const LIST_MAX = 2_097_152;       // a very long film
const LIST_WAIT_MS = 60_000;      // a conversion that starts
const NONCE = /^[A-Za-z0-9_-]{22}$/;

export function newMessage(who, to, kind, data, now) {
  const nonce = randomBytes(16).toString("base64url");
  return { nonce, sealed: seal(who, "message", { v: PROTOCOL, from: who.id, to, at: now, nonce, kind, data }) };
}

/** What a message says when it is whole, signed, recent and for us; null otherwise. */
export function readMessage(sealed, me, now) {
  let from;
  try { from = JSON.parse(sealed.b).from; } catch { return null; }
  const m = open(from, "message", sealed);
  if (!m || m.to !== me || m.from === me || !Number.isSafeInteger(m.at) || Math.abs(now - m.at) > CLOCK_MS || typeof m.nonce !== "string" || !NONCE.test(m.nonce) || typeof m.kind !== "string") return null;
  return m;
}

export const answerTo = (who, message, status, data) => seal(who, "answer", { from: who.id, to: message.from, re: message.nonce, status, data });

/** Remembers the numbers used once, as long as a message may still be accepted. */
export function createOnce(max = 200_000) {
  const seen = new Map();
  return (key, now) => {
    if (seen.has(key)) return false;
    for (const [old, at] of seen) { if (now - at <= 2 * CLOCK_MS) break; seen.delete(old); }
    if (seen.size >= max) return false;   // refuses rather than forgets
    seen.set(key, now);
    return true;
  };
}

// ---------- Sending ----------

const PRIVATE = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]]) PRIVATE.addSubnet(net, bits, "ipv4");
const PUBLIC6 = new BlockList();
PUBLIC6.addSubnet("2000::", 3, "ipv6");
const ODD6 = new BlockList();   // addresses that wrap an IPv4 one
ODD6.addSubnet("2002::", 16, "ipv6"); ODD6.addSubnet("2001::", 32, "ipv6");

/** An address of the Internet, never one of the home or of Docker: a member's list must not send us knocking there. */
export function isPublic(ip) {
  const kind = isIP(ip);
  if (kind === 4) return !PRIVATE.check(ip, "ipv4");
  return kind === 6 && PUBLIC6.check(ip, "ipv6") && !ODD6.check(ip, "ipv6");
}

/** The name is looked up here, and the connection goes to the address checked, not to a second look. */
function publicLookup(name, options, done) {
  lookup(name, { ...options, all: true }, (err, list) => {
    if (err) return done(err);
    const good = list.filter((a) => isPublic(a.address));
    if (!good.length) return done(Object.assign(new Error("not a public address"), { code: "ENOTPUBLIC" }));
    return options.all ? done(null, good) : done(null, good[0].address, good[0].family);
  });
}

/** Where nginx must knock to fetch a film from that Kino: { url, host }, the address being checked here; null when it is not a public one. */
export async function placeOf(address, local, look = lookup) {
  const { protocol, hostname, host, port } = new URL(address);
  if (local) return { url: `${protocol}//${host}`, host };
  const list = await new Promise((resolve) => { look(hostname, { all: true }, (err, found) => resolve(err ? [] : found)); });
  const good = list.filter((a) => isPublic(a.address)).sort((a, b) => a.family - b.family)[0];
  return good && protocol === "https:" ? { url: `https://${good.family === 6 ? `[${good.address}]` : good.address}:${port || 443}`, host } : null;
}

/** What an address answers, as text: nothing of the home is ever reached, and nothing too long is kept. */
function call(url, { method, headers, body, local, max, wait, whole = false }) {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "http:" ? http : https)(url, {
      method, headers: { ...headers, "User-Agent": "Kino" },
      signal: AbortSignal.timeout(wait), agent: false, ...(local ? {} : { lookup: publicLookup }),
    }, (res) => {
      if (whole && res.statusCode !== 200) { res.on("error", () => {}); reject(new Error(`status ${res.statusCode}`)); req.destroy(); return; }
      const chunks = [];
      let size = 0;
      res.on("data", (c) => { size += c.length; if (size > max) req.destroy(new Error("answer too long")); else chunks.push(c); });
      res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end(body);
  });
}
const post = (address, body, local) => call(new URL("/federation/v1", address), {
  method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) }, body, local, max: BODY_MAX, wait: TIMEOUT_MS,
});

/** A list of pieces of a film that Kino lends us, as it says it; null when it does not come. */
export async function fetchList(address, piece, ticket, { local = false } = {}) {
  try { return await call(new URL(`/federation/play/${piece}`, address), { method: "GET", headers: { "X-Kino-Ticket": ticket }, local, max: LIST_MAX, wait: LIST_WAIT_MS, whole: true }); } catch { return null; }
}

/** Sends a message and gives { status, data }; null when nothing answers or when the answer is not that Kino's. */
export async function send(who, { address, id }, kind, data, { local = false, now = Date.now } = {}) {
  if (!address || !isId(id)) return null;
  const { nonce, sealed } = newMessage(who, id, kind, data, now());
  try {
    const answer = open(id, "answer", JSON.parse(await post(address, JSON.stringify(sealed), local)));
    if (!answer || answer.to !== who.id || answer.re !== nonce) return null;
    return { status: Number(answer.status), data: answer.data ?? null };
  } catch { return null; }
}
