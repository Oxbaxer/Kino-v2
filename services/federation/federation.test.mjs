// Several Kinos in memory, talking through a made-up network: node --test services/federation
import { test } from "node:test";
import assert from "node:assert/strict";
import { isId, newIdentity, open, seal, soundIdentity } from "./identity.mjs";
import { acceptRoster, cleanAddress, cleanName, makeCard, newGroup, parseLink, readCard, withMembers } from "./groups.mjs";
import { createHub, newState } from "./hub.mjs";
import { answerTo, createOnce, isPublic, newMessage, readMessage } from "./wire.mjs";

const FILMS = "a".repeat(32), SECRET = "b".repeat(32), FILM = "1".repeat(32), HIDDEN = "2".repeat(32);

function world() {
  const clock = { t: 1_800_000_000_000 };
  const now = () => clock.t;
  const kinos = new Map();   // address → { hub, off }
  const wire = [];
  function add(name, { reachable = true } = {}) {
    const address = reachable ? `https://${name}.example.org` : "";
    const held = { [FILMS]: [FILM], [SECRET]: [HIDDEN] };
    const shared = { people: async () => [], picture: async () => Buffer.from("x"), libraries: async () => [{ id: FILMS, name: "Films" }], holds: async (t, libs) => libs.some((l) => held[l]?.includes(t)) };
    const box = { state: newState(), off: false, address, shared };
    const send = async (who, to, kind, data) => {
      const there = kinos.get(to.address);
      if (!there || there.off || box.off) return null;
      const { nonce, sealed } = newMessage(who, to.id, kind, data, now());
      wire.push({ to: to.address, sealed });
      const { body } = await there.hub.receive(JSON.parse(JSON.stringify(sealed)));
      const answer = body && open(to.id, "answer", body);
      return answer && answer.to === who.id && answer.re === nonce ? { status: answer.status, data: answer.data } : null;
    };
    box.send = (to, kind, data) => send(box.state.identity, { id: to.state.identity.id, address: to.address }, kind, data);
    box.hub = createHub({ state: box.state, save: async (s) => { box.state = s; }, send, shared, address, now });
    box.id = box.state.identity.id;
    if (address) kinos.set(address, box);
    return box;
  }
  return { clock, add, wire };
}
const settle = () => new Promise((resolve) => { setTimeout(resolve, 20); });
const group = (box) => box.state.groups[0];
const names = async (box) => (await box.hub.view()).groups[0].members.map((m) => m.name).sort();

async function pair(w, one = true) {
  const a = w.add("anna"), b = w.add("basile");
  await a.hub.rename("Chez Anna"); await b.hub.rename("Chez Basile");
  const fed = await a.hub.create("La famille", [FILMS]);
  await a.hub.invite(fed, one);
  const link = (await a.hub.view()).groups[0].invites[0].link;
  return { a, b, fed, link };
}

test("an identity signs, and nothing else passes for it", () => {
  const a = newIdentity(), b = newIdentity();
  assert.ok(isId(a.id) && soundIdentity(a) && !soundIdentity({ ...a, id: b.id }));
  const text = seal(a, "card", { x: 1 });
  assert.deepEqual(open(a.id, "card", text), { x: 1 });
  assert.equal(open(b.id, "card", text), null);
  assert.equal(open(a.id, "roster", text), null, "one kind of text is never taken for another");
  assert.equal(open(a.id, "card", { ...text, b: text.b.replace("1", "2") }), null);
  const last = a.id.at(-1), twin = a.id.slice(0, -1) + "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"["ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".indexOf(last) + 1];
  assert.equal(isId(twin), false, "a key has one spelling only");
});

test("names and addresses are cleaned, and only the Internet can be reached", () => {
  assert.equal(cleanName("  Chez\u202e \n Sam\u0000 "), "Chez Sam");
  assert.equal(cleanName("é".repeat(60)).length, 40);
  assert.equal(cleanAddress("https://sam.duckdns.org/"), "https://sam.duckdns.org");
  for (const bad of ["http://sam.duckdns.org", "https://kino", "https://192.168.1.2", "https://sam.org/x", "https://a:b@sam.org", "https://[::1]", "javascript:1", "", null]) assert.equal(cleanAddress(bad), "", String(bad));
  for (const ip of ["8.8.8.8", "2a01:e0a::1"]) assert.ok(isPublic(ip), ip);
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.18.0.4", "192.168.1.1", "169.254.169.254", "100.64.1.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "2002:0a00:0001::", "x"]) assert.ok(!isPublic(ip), ip);
});

test("a message counts once, for its reader only, and not for long", () => {
  const a = newIdentity(), b = newIdentity(), c = newIdentity();
  const { sealed } = newMessage(a, b.id, "list", {}, 1_000_000);
  assert.equal(readMessage(sealed, b.id, 1_000_000).from, a.id);
  assert.equal(readMessage(sealed, c.id, 1_000_000), null);
  assert.equal(readMessage(sealed, b.id, 1_000_000 + 11 * 60_000), null);
  const once = createOnce(2);
  assert.deepEqual([once("x", 0), once("x", 1), once("y", 1), once("z", 1)], [true, false, true, false]);
  assert.ok(once("z", 30 * 60_000), "old numbers make room");
  assert.ok(open(b.id, "answer", answerTo(b, { from: a.id, nonce: "n" }, 200, null)));
});

test("a link for one Kino: it looks, joins at once, and the link is spent", async () => {
  const w = world(), { a, b, link } = await pair(w);
  assert.deepEqual(await b.hub.look(`Rejoins-nous ! ${link} à bientôt`).then(({ name, steward, members }) => ({ name, steward, members })), { name: "La famille", steward: "Chez Anna", members: 1 });
  await b.hub.join(link, []);
  assert.deepEqual(await names(a), ["Chez Anna", "Chez Basile"]);
  assert.deepEqual(await names(b), ["Chez Anna", "Chez Basile"]);
  const c = w.add("chloe"); await c.hub.rename("Chez Chloé");
  await assert.rejects(c.hub.join(link, []), /ne marche plus/);
  const secret = parseLink(link).secret;
  assert.ok(!w.wire.some((m) => JSON.stringify(m.sealed).includes(secret)), "the secret itself never travels");
});

test("a link for several: each waits for a yes; a no or a late link closes the door", async () => {
  const w = world(), { a, b, fed, link } = await pair(w, false);
  const c = w.add("chloe", { reachable: false }); await c.hub.rename("Chez Chloé");
  await b.hub.join(link, []); await c.hub.join(link, []);
  assert.deepEqual([group(b).state, group(c).state], ["waiting", "waiting"]);
  assert.equal((await b.send(a, "title", { fed, title: FILM })).status, 403, "waiting gives nothing");
  await a.hub.decide(fed, b.id, "accept"); await a.hub.decide(fed, c.id, "refuse"); await settle();
  assert.equal(group(b).state, "in", "told at once");
  await c.hub.refreshAll();
  assert.equal(group(c).state, "out");
  w.clock.t += 8 * 86_400_000;
  await assert.rejects(w.add("dora").hub.look(link), /ne marche plus/);
  // The creator has the card of the one who left: that is not enough to put it back.
  const back = withMembers(a.state.identity, group(a), [...group(a).cards, c.state.card], { at: 9 });
  await a.send(c, "news", { fed, roster: back.roster });
  assert.equal(group(c).state, "out");
});

test("only what is shared is given, and cutting, blocking or leaving acts at once", async () => {
  const w = world(), { a, b, fed, link } = await pair(w);
  await b.hub.join(link, [FILMS]);
  const title = (from, to, t) => from.send(to, "title", { fed, title: t }).then((r) => r.status);
  assert.equal(await title(b, a, FILM), 200);
  assert.equal(await title(b, a, HIDDEN), 403);
  assert.equal(await title(b, a, "../x"), 403);
  const stranger = w.add("eve");
  assert.equal(await title(stranger, a, FILM), 403);
  await a.hub.settle(fed, { paused: true });
  assert.equal(await title(b, a, FILM), 403);
  await a.hub.settle(fed, { paused: false, libraries: [] });
  assert.equal(await title(b, a, FILM), 403);
  await a.hub.settle(fed, { libraries: [FILMS] });
  await a.hub.block(b.id, true);
  assert.equal(await title(b, a, FILM), 403);
  await a.hub.block(b.id, false);
  assert.equal(await title(b, a, FILM), 200);
  await a.hub.decide(fed, b.id, "exclude");
  assert.equal(await title(b, a, FILM), 403);
  assert.equal(group(b).state, "out");
  assert.equal(await title(a, b, FILM), 403, "the one excluded no longer gives either");
});

test("sharing cut while the server was still looking is refused", async () => {
  const w = world(), { a, b, fed, link } = await pair(w);
  await b.hub.join(link, []);
  a.shared.holds = async () => { await a.hub.settle(fed, { paused: true }); return true; };
  assert.equal((await b.send(a, "title", { fed, title: FILM })).status, 403);
});

test("the list passes from member to member when its creator is off; nobody else can write it", async () => {
  const w = world(), { a, b, fed, link } = await pair(w);
  await b.hub.join(link, []);
  const c = w.add("chloe"); await c.hub.rename("Chez Chloé");
  await a.hub.invite(fed, true);
  b.off = true;
  await c.hub.join((await a.hub.view()).groups[0].invites[0].link, []); await settle();
  assert.equal(group(b).cards.length, 2);
  b.off = false; a.off = true;
  await b.hub.refreshAll();
  // b does not know c yet, and a is off: nothing to learn from; once a is back it learns.
  a.off = false; await b.hub.refreshAll();
  assert.equal(group(b).cards.length, 3);
  const forged = withMembers(b.state.identity, { ...group(b) }, group(b).cards.slice(0, 1), { at: 1 });
  assert.equal(acceptRoster(group(c), forged.roster, c.id), group(c), "signed by another: ignored");
  const old = group(c);
  await a.hub.decide(fed, b.id, "exclude"); await settle();
  assert.equal(acceptRoster(group(c), old.roster, c.id), group(c), "an older list never comes back");
});

test("someone excluded cannot come back with a link without a yes", async () => {
  const w = world(), { a, b, fed, link } = await pair(w);
  await b.hub.join(link, []);
  await a.hub.decide(fed, b.id, "exclude");
  await a.hub.invite(fed, true);
  await b.hub.join((await a.hub.view()).groups[0].invites[0].link, []);
  assert.equal(group(b).state, "waiting");
  assert.equal((await a.hub.view()).groups[0].waiting[0].name, "Chez Basile");
});

test("a new name reaches the lists; its creator leaving closes the federation", async () => {
  const w = world(), { a, b, fed, link } = await pair(w);
  await b.hub.join(link, []);
  w.clock.t += 1_000;
  await b.hub.rename("Le salon de Basile"); await settle();
  assert.deepEqual(await names(a), ["Chez Anna", "Le salon de Basile"]);
  await a.hub.leave(fed);
  assert.deepEqual([group(a).state, group(b).state], ["closed", "closed"]);
  assert.equal((await b.send(a, "title", { fed, title: FILM })).status, 403);
  assert.equal((await w.add("eve").send(a, "list", { fed, rev: 0 })).data, null, "a closed list is for its members");
  await a.hub.leave(fed);
  assert.equal(a.state.groups.length, 0);
});

test("leaving is immediate, even when nobody answers", async () => {
  const w = world(), { a, b, fed, link } = await pair(w);
  await b.hub.join(link, [FILMS]);
  a.off = true;
  await b.hub.leave(fed);
  a.off = false;
  assert.equal(b.state.groups.length, 0);
  assert.equal((await a.send(b, "title", { fed, title: FILM })).status, 403);
});

test("the same message twice, a link cut short or our own, are refused", async () => {
  const w = world(), { a, b, link } = await pair(w);
  await b.hub.join(link, []);
  const again = w.wire.length;
  await b.hub.refreshAll();
  assert.equal((await a.hub.receive(w.wire[again].sealed)).code, 409);
  assert.equal((await a.hub.receive({ b: "{}", s: "x" })).code, 400);
  await assert.rejects(b.hub.look(link.slice(0, -4)), /pas complet/);
  await assert.rejects(a.hub.look(link), /ton propre Kino/);
});

test("a swollen card is refused, and strangers cannot use up what members may ask", async () => {
  const w = world(), { a, b, fed, link } = await pair(w);
  await b.hub.join(link, []);
  const big = seal(b.state.identity, "card", { id: b.id, name: "Basile", address: "", at: 9e15, more: "x".repeat(5_000) });
  await b.send(a, "card", { fed, card: big });
  assert.deepEqual(await names(a), ["Chez Anna", "Chez Basile"]);
  const eve = w.add("eve");
  for (let i = 0; i < 320; i += 1) await eve.send(a, "title", { fed, title: FILM });
  assert.equal(await w.add("other").send(a, "title", { fed, title: FILM }), null, "all strangers together");
  assert.equal((await b.send(a, "title", { fed, title: FILM })).status, 200);
});

test("a link for one Kino used twice at the same instant lets one in", async () => {
  const w = world(), { a, b, link } = await pair(w);
  const c = w.add("chloe"); await c.hub.rename("Chez Chloé");
  const done = await Promise.allSettled([b.hub.join(link, []), c.hub.join(link, [])]);
  assert.deepEqual(done.map((d) => d.status).sort(), ["fulfilled", "rejected"]);
  assert.equal((await names(a)).length, 2);
});

test("200 Kinos: the list stays small enough to send", () => {
  const who = newIdentity();
  const card = (n) => { const k = newIdentity(); return makeCard(k, { name: `Kino numéro ${n} avec un nom long ${n}`, address: `https://un-nom-assez-long-${n}.duckdns.org` }, 1); };
  const g = withMembers(who, newGroup(who, "Tous", makeCard(who, { name: "A", address: "" }, 1), [], 1), Array.from({ length: 200 }, (_, n) => card(n)), { at: 1 });
  const size = Buffer.byteLength(JSON.stringify(answerTo(who, { from: who.id, nonce: "n" }, 200, { roster: g.roster })));
  assert.ok(size < 300_000, String(size));
  assert.ok(readCard(g.cards[0]));
});
