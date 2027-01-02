// The federations of this Kino: what its administrator asks for, and what the other Kinos may ask through the door (receive). All the state is
// one object, replaced whole at each change and saved (save); the network (send), the clock and the libraries (shared) are given, for the tests.
import { HttpError } from "../keys/lib.mjs";
import { newIdentity, shortOf } from "./identity.mjs";
import {
  LIMITS, acceptRoster, cleanName, inviteFor, isFed, isId, isMember, linkOf, makeCard, membersOf, newGroup, newInvite, parseLink, proofOf, readCard, replaceCard, withMembers,
} from "./groups.mjs";
import { readLend } from "./lend.mjs";
import { PROTOCOL, answerTo, createOnce, readMessage } from "./wire.mjs";

const LIB = /^[0-9a-f]{32}$/;
const PER_MINUTE = 240;    // for each Kino we know
const STRANGERS = 300;     // for all the others together: their keys cost nothing to make
const AT_ONCE = 8;
const ASK_OTHERS = 3;
const PICTURES = 6;          // in one message
const PICTURES_MAX = 340_000;
const SILENT = "Ce Kino ne répond pas. Vérifie le lien, et que l’autre Kino est allumé et joignable, puis réessaie.";
const DEAD_LINK = "Ce lien ne marche plus : il a expiré, ou il a déjà servi. Demande-en un nouveau.";

export const newState = () => ({ identity: newIdentity(), name: "", card: null, groups: [], blocked: [], people: [] });

async function inTurn(list, work) {
  const todo = [...list];
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, todo.length) }, async () => { while (todo.length) await work(todo.shift()); }));
}

export function createHub({ state: first, save, send, shared, catalog = null, lender = null, onFresh = () => {}, address = "", local = false, now = Date.now }) {
  let state = first;
  const me = () => state.identity;
  const once = createOnce();
  const asked = new Map();      // who, or "" for all strangers → { since, count }
  const answered = new Map();   // who → when it last answered or wrote to us
  const failed = new Set();     // who did not answer last time

  const change = (next) => { state = { ...state, ...next }; return save(state); };
  const setGroup = (group) => change({ groups: state.groups.map((g) => (g.id === group.id ? group : g)) });
  const groupOf = (id) => state.groups.find((g) => g.id === id);
  const mine = (group) => group.steward === me().id;
  const isBlocked = (id) => state.blocked.some((b) => b.id === id);
  const members = (group) => membersOf(group, local);
  const others = (group) => members(group).filter((m) => m.id !== me().id && m.address && !isBlocked(m.id));

  async function tell(to, kind, data) {
    const answer = await send(me(), to, kind, data, { local, now });
    if (answer) { answered.set(to.id, now()); failed.delete(to.id); } else failed.add(to.id);
    return answer;
  }

  function need(id, { steward = false } = {}) {
    const group = groupOf(id);
    if (!group) throw new HttpError(404, "Cette fédération n’existe plus sur ce Kino.");
    if (steward && (!mine(group) || group.state !== "in")) throw new HttpError(403, "Seul le Kino qui a créé cette fédération peut faire cela.");
    return group;
  }

  const libs = (list) => {
    if (!Array.isArray(list) || list.length > 100 || list.some((l) => typeof l !== "string" || !LIB.test(l))) throw new HttpError(400, "Demande illisible.");
    return [...new Set(list)];
  };

  /** Our card, made again when our name or our address changed. */
  function card() {
    if (!state.name) throw new HttpError(409, "Donne d’abord un nom à ton Kino.");
    const known = state.card && readCard(state.card, local);
    if (known && known.name === state.name && known.address === address) return state.card;
    state = { ...state, card: makeCard(me(), { name: state.name, address }, Math.max(now(), (known?.at || 0) + 1)) };
    return state.card;
  }

  /** The list given to everyone at once, as far as they answer; the others ask for it by themselves. */
  const spread = (group, gone = []) => inTurn([...others(group), ...gone.filter((m) => m.address && !isBlocked(m.id))], (m) => tell(m, "news", { fed: group.id, roster: group.roster }));

  async function relist(group, cards, options = {}) {
    const next = withMembers(me(), group, cards, { ...options, at: now() });
    await setGroup(next);
    return next;
  }

  /** Our card reaches the lists: ours directly, the others through their steward. */
  async function publishCard() {
    const ours = card();
    for (const { id } of state.groups) {
      const group = groupOf(id);   // as it is now: another change may have come meanwhile
      if (!group || !["in", "waiting"].includes(group.state)) continue;
      if (mine(group)) {
        const cards = replaceCard(group.cards, ours, local);
        if (cards !== group.cards) spread(await relist(group, cards));
      } else tell(stewardOf(group), "card", { fed: group.id, card: ours });
    }
    await save(state);
  }

  /** The steward at the address of its card, else at the one of the link we joined with. */
  function stewardOf(group) {
    return { id: group.steward, address: members(group).find((m) => m.id === group.steward)?.address || group.via || "" };
  }

  // ---------- Keeping up to date ----------

  async function refresh(id) {
    const group = groupOf(id);
    if (!group || mine(group) || !["in", "waiting"].includes(group.state)) return;
    const question = { fed: id, rev: group.rev };
    const steward = await tell(stewardOf(group), "list", question);
    const current = groupOf(id);
    if (!current) return;
    if (steward?.status === 200) {
      if (steward.data?.roster) await take(current, steward.data.roster);
      // Our address changed while the steward could not hear us.
      const ours = groupOf(id);
      const listed = ours?.state === "in" && members(ours).find((m) => m.id === me().id);
      if (listed && listed.at < readCard(card(), local).at) tell(stewardOf(ours), "card", { fed: id, card: card() });
      return;
    }
    if (steward?.status === 410) { if (["in", "waiting"].includes(current.state)) await setGroup({ ...current, state: "out" }); return; }
    if (steward || current.state !== "in") return;
    // The steward is off: its list, signed, is as good from another member.
    const some = others(current).filter((m) => m.id !== current.steward).sort(() => Math.random() - 0.5).slice(0, ASK_OTHERS);
    await inTurn(some, async (m) => {
      const answer = await tell(m, "list", question);
      const then = groupOf(id);
      if (then && answer?.status === 200 && answer.data?.roster) await take(then, answer.data.roster);
    });
  }

  /** A list received: kept when it is the steward's and newer. */
  async function take(group, roster) {
    const next = acceptRoster(group, roster, me().id, local);
    if (next !== group) await setGroup(next);
  }

  // ---------- The titles ----------

  /** Who may lend us something: { kino, fed, name, silent }, once for each federation we share. */
  const links = () => state.groups.filter((g) => g.state === "in").flatMap((g) => others(g).map((m) => ({ kino: m.id, fed: g.id, name: m.name, silent: failed.has(m.id) })));

  /** A question to one of them, at its address of today. */
  async function askMember({ kino, fed }, kind, data) {
    const to = groupOf(fed) && others(groupOf(fed)).find((m) => m.id === kino);
    return to ? tell(to, kind, { fed, ...data }) : null;
  }

  /** Says to the members that there is something new here: they come and ask when it suits them. */
  const freshFor = (group) => inTurn(others(group), (m) => tell(m, "fresh", { fed: group.id }));
  const tellFresh = () => inTurn(state.groups.filter(lends), freshFor);

  // ---------- The door: what another Kino may ask. Everything else is refused ----------

  function tooMany(from, known) {
    const t = now();
    const who = known ? from : "";
    const seen = asked.get(who);
    const fresh = !seen || t - seen.since > 60_000;
    const count = fresh ? 1 : seen.count + 1;
    asked.set(who, { since: fresh ? t : seen.since, count });
    return count > (known ? PER_MINUTE : STRANGERS);
  }

  const REFUSED = [403, null];   // the same answer for « unknown », « blocked » and « not here »: it teaches nothing

  async function joinDoor(from, data, real) {
    const group = groupOf(data.fed);
    const invite = group && mine(group) && group.state === "in" ? inviteFor(group, data, from, now()) : null;
    if (!invite) return [410, null];
    const facts = { name: group.name, steward: state.name, members: members(group).length, one: invite.one };
    if (!real) return [200, facts];
    if (isMember(group, from, local)) return [200, { state: "in", roster: group.roster }];
    const theirs = readCard(data.card, local);
    if (theirs?.id !== from) return [400, null];
    const sealed = { b: data.card.b, s: data.card.s };
    if (members(group).length >= LIMITS.members) return [409, null];
    // A link for several Kinos, or someone excluded before: the steward decides.
    if (!invite.one || group.gone.includes(from)) {
      if (!group.waiting.some((w) => readCard(w, local)?.id === from)) {
        if (group.waiting.length >= LIMITS.waiting) return [409, null];
        await setGroup({ ...group, waiting: [...group.waiting, sealed], invites: used(group, invite) });
      }
      return [200, { ...facts, state: "waiting" }];
    }
    const next = await relist({ ...group, invites: used(group, invite) }, [...group.cards, sealed]);
    spread(next);
    return [200, { state: "in", roster: next.roster }];
  }

  const used = (group, invite) => group.invites.map((i) => (i.id === invite.id ? { ...i, uses: i.uses + 1 } : i)).filter((i) => !(i.one && i.uses));

  async function listDoor(from, group, data) {
    if (isMember(group, from, local)) return [200, Number(data.rev) < group.rev ? { state: "in", roster: group.roster } : { state: "in" }];
    if (!mine(group)) return REFUSED;
    if (group.state === "in" && group.waiting.some((w) => readCard(w, local)?.id === from)) return [200, { state: "waiting" }];
    return group.state === "closed" && members(group).some((c) => c.id === from) ? [200, { state: "closed", roster: group.roster }] : [410, null];
  }

  /** What this group may take from us: nothing when the sharing is cut, empty, or when we are out. */
  const lends = (group) => group.state === "in" && !group.paused && group.libraries.length > 0;
  /** Looked up again after waiting for the server: the sharing may have been cut meanwhile. */
  function stillLends(group, from) {
    const current = groupOf(group.id);
    return Boolean(current) && lends(current) && isMember(current, from, local) && !isBlocked(from) && current.libraries.join() === group.libraries.join();
  }

  /** The federation when this Kino may take something from it now, else null (lend.mjs asks before each piece). */
  const lendsTo = (from, fed) => { const group = groupOf(fed); return group && stillLends(group, from) ? group : null; };

  async function pictureDoor(from, group, data) {
    const titles = Array.isArray(data.titles) ? [...new Set(data.titles)].slice(0, PICTURES).filter((t) => typeof t === "string") : [];
    const found = await Promise.all(titles.map(async (t) => (await shared.holds(t, group.libraries) ? [t, await shared.picture(t, String(data.what))] : [t, null])));
    if (!stillLends(group, from)) return REFUSED;
    const pictures = {};
    let size = 0;
    for (const [t, bytes] of found) {
      if (!bytes || size + bytes.length > PICTURES_MAX) continue;
      size += bytes.length;
      pictures[t] = bytes.toString("base64");
    }
    return [200, { pictures }];
  }

  async function door(m) {
    const data = m.data && typeof m.data === "object" ? m.data : {};
    if (isBlocked(m.from) || !isFed(data.fed)) return REFUSED;
    if (m.kind === "look" || m.kind === "join") return joinDoor(m.from, data, m.kind === "join");
    const group = groupOf(data.fed);
    if (!group) return m.kind === "list" ? [410, null] : REFUSED;
    // Once out, only a new link brings a Kino back: its creator cannot put it in again by himself.
    if (m.kind === "news") { if (m.from === group.steward && !mine(group) && ["in", "waiting"].includes(group.state)) await take(group, data.roster); return [200, null]; }
    if (m.kind === "list") return listDoor(m.from, group, data);
    const waiting = mine(group) && group.waiting.some((w) => readCard(w, local)?.id === m.from);
    if (m.kind === "leave" && waiting) { await setGroup({ ...group, waiting: without(group.waiting, m.from) }); return [200, null]; }
    if (!isMember(group, m.from, local)) return REFUSED;
    if (m.kind === "hello") return [200, { protocol: PROTOCOL }];
    if (m.kind === "card" && mine(group)) {
      const cards = readCard(data.card, local)?.id === m.from ? replaceCard(group.cards, data.card, local) : group.cards;
      if (cards !== group.cards) spread(await relist(group, cards));
      return [200, null];
    }
    if (m.kind === "leave" && mine(group)) { spread(await relist(group, without(group.cards, m.from))); return [200, null]; }
    if (m.kind === "fresh") { if (group.state === "in") onFresh(m.from, group.id); return [200, null]; }
    if (m.kind === "stop" && lender) return lender().stop(m.from, data.ticket);
    if (!lends(group)) return REFUSED;
    if (m.kind === "catalog" && catalog) return !catalog.ready() ? [503, null] : [200, catalog.page(group.libraries, data.token, data.since)];
    if (m.kind === "picture") return pictureDoor(m.from, group, data);
    if (m.kind === "play" && lender) return lender().play(m.from, group, data);
    if (m.kind === "still" && lender) return lender().still(m.from, data.ticket);
    if (m.kind === "title") return await shared.holds(String(data.title), group.libraries) && stillLends(group, m.from) ? [200, { shared: true }] : REFUSED;
    return REFUSED;
  }

  const without = (cards, id) => cards.filter((c) => readCard(c, local)?.id !== id);

  /** A message from outside: { code, body }. Nothing signed is answered to what is not a whole message for us. */
  async function receive(sealed) {
    const m = readMessage(sealed, me().id, now());
    if (!m) return { code: 400, body: null };
    if (m.v !== PROTOCOL) return { code: 200, body: answerTo(me(), m, 426, null) };
    // Only Kinos we know are remembered: strangers can only look at or use a link, which is harmless twice.
    const known = state.groups.some((g) => isMember(g, m.from, local) || g.steward === m.from);
    if (tooMany(m.from, known)) return { code: 429, body: null };
    if (known && !once(`${m.from}:${m.nonce}`, now())) return { code: 409, body: null };
    if (known && !isBlocked(m.from)) { answered.set(m.from, now()); }
    const [status, data] = await door(m);
    return { code: 200, body: answerTo(me(), m, status, data) };
  }

  // ---------- What the administrator does ----------

  async function view() {
    const [libraries, people] = await Promise.all([shared.libraries(), shared.people()]);
    const lent = new Map((catalog?.counts() || []).map((c) => [`${c.kino} ${c.fed}`, c.titles]));
    const person = (c) => ({ id: c.id, name: c.name, host: c.address.replace(/^https?:\/\//, ""), short: shortOf(c.id) });
    return {
      name: state.name, address, short: shortOf(me().id), libraries,
      people: people && people.map((p) => ({ ...p, on: p.admin || opened(p.id) })),
      blocked: state.blocked.map((b) => ({ ...b, short: shortOf(b.id) })),
      groups: state.groups.map((g) => ({
        id: g.id, name: g.name, state: g.state, mine: mine(g), paused: g.paused, libraries: g.libraries, lend: readLend(g.lend),
        playing: (lender?.().playing(g.id) || []).map((p) => ({ ...p, kino: members(g).find((m) => m.id === p.kino)?.name || "" })),
        members: members(g).map((m) => ({
          ...person(m), me: m.id === me().id, steward: m.id === g.steward, blocked: isBlocked(m.id),
          seen: answered.get(m.id) || null, silent: failed.has(m.id), titles: lent.get(`${m.id} ${g.id}`) || 0,
        })),
        waiting: mine(g) ? g.waiting.map((w) => readCard(w, local)).filter(Boolean).map(person) : [],
        invites: mine(g) ? g.invites.filter((i) => i.until > now()).map((i) => ({ id: i.id, one: i.one, until: i.until, uses: i.uses, link: address ? linkOf(address, g, i) : "" })) : [],
      })),
    };
  }

  const opened = (user) => (state.people || []).includes(user);
  /** The accounts that see the titles of the others. Administrators always do. */
  async function openTo(list) {
    if (!Array.isArray(list) || list.length > 1_000 || list.some((u) => typeof u !== "string" || !LIB.test(u))) throw new HttpError(400, "Demande illisible.");
    await change({ people: [...new Set(list)] });
  }

  async function rename(value) {
    const name = cleanName(value);
    if (!name) throw new HttpError(400, "Écris le nom de ton Kino.");
    await change({ name });
    await publishCard();
  }

  async function create(value, libraries) {
    const name = cleanName(value);
    if (!name) throw new HttpError(400, "Écris le nom de la fédération.");
    if (!address) throw new HttpError(409, "Pour créer une fédération, ton Kino doit avoir une adresse sur Internet : active d’abord l’accès depuis l’extérieur, dans Options.");
    if (state.groups.length >= LIMITS.groups) throw new HttpError(409, "Ce Kino fait déjà partie de 20 fédérations : quittes-en une d’abord.");
    const group = newGroup(me(), name, card(), libs(libraries), now());
    await change({ groups: [...state.groups, group] });
    return group.id;
  }

  function linkFrom(text) {
    const link = parseLink(text, local);
    if (!link) throw new HttpError(400, "Ce lien n’est pas complet : copie-le en entier, puis colle-le ici.");
    if (link.steward === me().id) throw new HttpError(409, "Ce lien vient de ton propre Kino : envoie-le à une autre personne.");
    if (isBlocked(link.steward)) throw new HttpError(409, "Tu as bloqué le Kino qui a créé ce lien. Débloque-le d’abord.");
    if (["in", "waiting"].includes(groupOf(link.fed)?.state)) throw new HttpError(409, "Ton Kino est déjà dans cette fédération.");
    return link;
  }

  const ask = (link, kind, more = {}) => tell({ id: link.steward, address: link.address }, kind, { fed: link.fed, invite: link.invite, proof: proofOf(link.secret, link.fed, me().id), ...more });

  function right(answer) {
    if (!answer) throw new HttpError(502, SILENT);
    if (answer.status === 426) throw new HttpError(409, "Les deux Kino n’ont pas des versions compatibles : mettez-les à jour tous les deux.");
    if (answer.status === 409) throw new HttpError(409, "Cette fédération est complète pour l’instant.");
    if (answer.status !== 200 || !answer.data) throw new HttpError(410, DEAD_LINK);
    return answer.data;
  }

  /** What the link leads to, before saying yes. */
  async function look(text) {
    const link = linkFrom(text);
    const facts = right(await ask(link, "look"));
    return { name: cleanName(facts.name), steward: cleanName(facts.steward), members: Number(facts.members) || 0, one: Boolean(facts.one), host: link.address.replace(/^https?:\/\//, ""), short: shortOf(link.steward) };
  }

  async function join(text, libraries) {
    const link = linkFrom(text);
    const chosen = libs(libraries);
    if (state.groups.filter((g) => g.id !== link.fed).length >= LIMITS.groups) throw new HttpError(409, "Ce Kino fait déjà partie de 20 fédérations : quittes-en une d’abord.");
    const facts = right(await ask(link, "join", { card: card() }));
    const blank = { id: link.fed, name: cleanName(facts.name) || "?", steward: link.steward, via: link.address, state: "waiting", rev: 0, cards: [], roster: null, libraries: chosen, paused: false, invites: [], waiting: [], gone: [] };
    const group = facts.state === "in" ? acceptRoster(blank, facts.roster, me().id, local) : blank;
    if (facts.state === "in" && group.state !== "in") throw new HttpError(502, SILENT);
    await change({ groups: [...state.groups.filter((g) => g.id !== link.fed), group] });
    return group.id;
  }

  async function settle(id, { libraries, paused, lend }) {
    const group = need(id);
    const next = { ...group, ...(libraries === undefined ? {} : { libraries: libs(libraries) }), ...(typeof paused === "boolean" ? { paused } : {}), ...(lend && typeof lend === "object" ? { lend: readLend(lend, readLend(group.lend)) } : {}) };
    await setGroup(next);
    if (next.state === "in" && (next.paused !== group.paused || next.libraries.join() !== group.libraries.join())) freshFor(next);
  }

  /** Leaves at once, whatever the others answer. The steward's departure closes the federation for everyone. */
  async function leave(id) {
    const group = need(id);
    const last = mine(group) && group.state === "in" ? withMembers(me(), group, group.cards, { closed: true, at: now() }) : null;
    // Closed, it stays as a trace until removed: whoever was off then can still learn it.
    if (last) { await setGroup({ ...last, state: "closed", libraries: [], invites: [], waiting: [] }); await Promise.race([spread(last), pause(4_000)]); return; }
    await change({ groups: state.groups.filter((g) => g.id !== id) });
    if (!mine(group) && ["in", "waiting"].includes(group.state)) await Promise.race([tell(stewardOf(group), "leave", { fed: id }), pause(4_000)]);
  }

  async function invite(id, one) {
    const group = need(id, { steward: true });
    const open = group.invites.filter((i) => i.until > now());
    if (open.length >= LIMITS.invites) throw new HttpError(409, "Il y a déjà 20 liens en cours : annules-en un d’abord.");
    const made = newInvite(one, now());
    await setGroup({ ...group, invites: [...open, made] });
    return made.id;
  }

  async function cancelInvite(id, which) {
    const group = need(id, { steward: true });
    await setGroup({ ...group, invites: group.invites.filter((i) => i.id !== which) });
  }

  async function decide(id, who, what) {
    const group = need(id, { steward: true });
    const sealed = group.waiting.find((w) => readCard(w, local)?.id === who);
    if (what === "exclude") {
      const gone = members(group).filter((m) => m.id === who && who !== me().id);
      if (!gone.length) throw new HttpError(404, "Ce Kino n’est plus dans la fédération.");
      const next = await relist({ ...group, gone: [...group.gone.filter((g) => g !== who), who].slice(-LIMITS.gone) }, without(group.cards, who));
      await Promise.race([spread(next, gone), pause(4_000)]);
      return;
    }
    if (!sealed) throw new HttpError(404, "Ce Kino n’attend plus de réponse.");
    const waiting = without(group.waiting, who);
    if (what === "refuse") { await setGroup({ ...group, waiting }); return; }
    if (members(group).length >= LIMITS.members) throw new HttpError(409, "Cette fédération est complète pour l’instant.");
    const next = await relist({ ...group, waiting, gone: group.gone.filter((g) => g !== who) }, [...without(group.cards, who), sealed]);
    await Promise.race([spread(next), pause(4_000)]);
  }

  async function block(id, on) {
    if (!isId(id) || id === me().id) throw new HttpError(400, "Demande illisible.");
    const rest = state.blocked.filter((b) => b.id !== id);
    if (on && rest.length >= 1_000) throw new HttpError(409, "La liste des Kino bloqués est pleine.");
    const name = state.groups.flatMap((g) => [...members(g), ...g.waiting.map((w) => readCard(w, local)).filter(Boolean)]).find((m) => m.id === id)?.name || "";
    await change({ blocked: on ? [...rest, { id, name }] : rest });
  }

  /** Every member that can be reached is asked whether it answers; lists are brought up to date. */
  async function check() {
    await inTurn(state.groups.map((g) => g.id), refresh);
    const asks = state.groups.filter((g) => g.state === "in").flatMap((g) => others(g).map((m) => ({ m, fed: g.id })));
    await inTurn([...new Map(asks.map((a) => [a.m.id, a])).values()], ({ m, fed }) => tell(m, "hello", { fed }));
  }

  const waitsFor = () => state.groups.some((g) => g.state === "waiting");

  return {
    receive, view, rename, create, look, join, settle, leave, invite, cancelInvite, decide, block, check, waitsFor, links, ask: askMember, lendsTo,
    addressOf: (kino, fed) => (groupOf(fed) && others(groupOf(fed)).find((m) => m.id === kino)?.address) || "", tellFresh, openTo, opened,
    start: async () => { if (state.name) await publishCard(); },
    refreshAll: () => inTurn(state.groups.map((g) => g.id), refresh),
  };
}

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms).unref(); });
