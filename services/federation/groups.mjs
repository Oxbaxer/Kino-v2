// What a federation is: a list of Kinos signed by its steward (the Kino that created it). Pure functions, tested alone.
// A card is what a Kino says of itself ({ id, name, address, at }), signed by it; the list holds the cards and a number that only goes up.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isId, open, seal } from "./identity.mjs";

export const LIMITS = { members: 200, waiting: 50, invites: 20, groups: 20, name: 40, days: 7, gone: 400 };
const CARD_MAX = 1_000;
const DAY = 86_400_000;
const FED = /^[0-9a-f]{32}$/;
const INVITE = /^[0-9a-f]{16}$/;

/** A name as it may be shown: one line, no invisible or direction-changing letters, 40 at most. */
export function cleanName(value) {
  if (typeof value !== "string") return "";
  return [...value.normalize("NFC").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, LIMITS.name).join("").trim();
}

/** An address as « https://name », or "" when it is not one. `local` also allows http and names without a dot (trials). */
export function cleanAddress(value, local = false) {
  let url;
  try { url = new URL(String(value)); } catch { return ""; }
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash || url.origin.length > 200) return "";
  if (local) return /^https?:$/.test(url.protocol) ? url.origin : "";
  const named = url.hostname.includes(".") && !/^[\d.]+$/.test(url.hostname) && !url.hostname.startsWith("[");
  return url.protocol === "https:" && named ? url.origin : "";
}

// ---------- Cards ----------

export const makeCard = (who, { name, address }, at) => seal(who, "card", { id: who.id, name, address, at });

/** What a signed card says, or null when it is not its own Kino that signed it. */
export function readCard(sealed, local = false) {
  let id;
  if (typeof sealed?.b !== "string" || sealed.b.length > CARD_MAX) return null;   // one swollen card would make the whole list too long to send
  try { id = JSON.parse(sealed.b).id; } catch { return null; }
  const card = open(id, "card", sealed);
  const name = cleanName(card?.name);
  if (!name || !Number.isSafeInteger(card.at)) return null;
  return { id, name, address: cleanAddress(card.address, local), at: card.at };
}

// ---------- The link that invites ----------

/** « https://address/#/federation/<code> »: the code holds the federation, the steward's key and the invitation's secret. */
export function linkOf(address, group, invite) {
  const code = Buffer.concat([Buffer.from([1]), Buffer.from(group.id, "hex"), Buffer.from(group.steward, "base64url"), Buffer.from(invite.id, "hex"), Buffer.from(invite.secret, "base64url")]);
  return `${address}/#/federation/${code.toString("base64url")}`;
}

/** { address, fed, steward, invite, secret } from a pasted link, or null. */
export function parseLink(text, local = false) {
  const found = /(https?:\/\/[^\s/#?]+)\/#\/federation\/([A-Za-z0-9_-]{100,120})(?![A-Za-z0-9_-])/.exec(typeof text === "string" ? text.slice(0, 2000) : "");
  const address = found && cleanAddress(found[1], local);
  const code = found && Buffer.from(found[2], "base64url");
  if (!address || code.length !== 81 || code[0] !== 1) return null;
  return {
    address, fed: code.subarray(1, 17).toString("hex"), steward: code.subarray(17, 49).toString("base64url"),
    invite: code.subarray(49, 57).toString("hex"), secret: code.subarray(57).toString("base64url"),
  };
}

/** Shows that a Kino holds the link without sending the secret itself: of no use to anyone else who sees it. */
export const proofOf = (secret, fed, id) => createHmac("sha256", Buffer.from(secret, "base64url")).update(`kino-join-1\n${fed}\n${id}`).digest("base64url");

export function newInvite(one, now) {
  return { id: randomBytes(8).toString("hex"), secret: randomBytes(24).toString("base64url"), one: Boolean(one), until: now + LIMITS.days * DAY, uses: 0 };
}

/** The invitation a request proves it holds, still open; or null. */
export function inviteFor(group, asked, id, now) {
  const invite = INVITE.test(asked?.invite) && (group.invites || []).find((i) => i.id === asked.invite);
  if (!invite || invite.until <= now || typeof asked.proof !== "string") return null;
  const [given, right] = [asked.proof, proofOf(invite.secret, group.id, id)].map((p) => Buffer.from(p));
  return given.length === right.length && timingSafeEqual(given, right) ? invite : null;
}

// ---------- The signed list ----------

const READ = new WeakMap();

/** The steward's federation with these cards: one more in the list's number, and the list signed again. */
export function withMembers(who, group, cards, { closed = false, at }) {
  const rev = group.rev + 1;
  return { ...group, rev, cards, roster: seal(who, "roster", { fed: group.id, name: group.name, rev, closed, at, cards }) };
}

export function newGroup(who, name, card, libraries, now) {
  const group = { id: randomBytes(16).toString("hex"), name, steward: who.id, state: "in", rev: 0, libraries, paused: false, invites: [], waiting: [], gone: [] };
  return withMembers(who, group, [card], { at: now });
}

/** The federation after a list received: only one signed by its steward, newer than ours, counts. Otherwise the same object. */
export function acceptRoster(group, sealed, me, local = false) {
  const list = open(group.steward, "roster", sealed);
  if (!list || list.fed !== group.id || !Number.isSafeInteger(list.rev) || list.rev <= group.rev || !Array.isArray(list.cards) || list.cards.length > LIMITS.members) return group;
  const cards = list.cards.filter((c) => readCard(c, local));
  const inside = cards.some((c) => readCard(c, local).id === me);
  return { ...group, name: cleanName(list.name) || group.name, rev: list.rev, cards, roster: { b: sealed.b, s: sealed.s }, state: list.closed ? "closed" : inside ? "in" : "out" };
}

/** The cards of a list, read: the signatures are checked once per list (cards never change in place). */
export function membersOf(group, local = false) {
  const cards = group.cards || [];
  if (!READ.has(cards)) READ.set(cards, cards.map((c) => readCard(c, local)).filter(Boolean));
  return READ.get(cards);
}
/** Only the members of a federation we are in ourselves. */
export const isMember = (group, id, local = false) => group.state === "in" && membersOf(group, local).some((m) => m.id === id);

/** A card in place of its Kino's older one (an older or equal one changes nothing). */
export function replaceCard(cards, sealed, local = false) {
  const card = readCard(sealed, local);
  const known = cards.find((c) => readCard(c, local)?.id === card?.id);
  if (!card || (known && readCard(known, local).at >= card.at)) return cards;
  const kept = { b: sealed.b, s: sealed.s };
  return known ? cards.map((c) => (c === known ? kept : c)) : [...cards, kept];
}

export const isFed = (id) => typeof id === "string" && FED.test(id);
export { isId };
