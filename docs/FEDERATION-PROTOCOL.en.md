# How Kinos talk to each other

🇫🇷 [En français](FEDERATION-PROTOCOL.md)

The public description of the federation's language, **version 1**, for anyone who wants to check it or write a compatible program. For the idea without the technical side:
[federation](FEDERATION.en.md). The code: [services/federation](../services/federation/).

## 1. In short

- Each Kino has an **Ed25519 key pair**, made once. The public key, in base64url (43 characters), is its **identifier**. The address may change, the identifier does not.
- Everything goes through one address: `POST https://<address>/federation/v1`, in JSON, 512 KB at most.
- Every message and every answer is **signed**. There is no password, no token and no central server.
- A federation is a **list signed** by the Kino that created it, its steward.

## 2. A signed text

```json
{ "b": "<the JSON, as text>", "s": "<the signature, in base64url>" }
```

The signature covers `kino-<kind>-1`, a line feed, then `b` as it is. The kind is `message`, `answer`, `card` or `roster`: a text of one kind is never accepted as another. The signature is checked
on `b` as received, before using it.

| Kind | Content of `b` | Signed by |
|---|---|---|
| `message` | `v`, `from`, `to`, `at` (milliseconds), `nonce` (16 bytes in base64url), `kind`, `data` | `from` |
| `answer` | `from`, `to`, `re` (the message's `nonce`), `status`, `data` | `from` |
| `card` | `id`, `name`, `address` (empty when the Kino cannot be reached), `at`; 1,000 characters at most | `id` |
| `roster` | `fed`, `name`, `rev`, `closed`, `at`, `cards` (200 at most) | the steward |

A message is refused when it is not for us, when it is more than ten minutes away from our clock, or when a member has already used that `nonce`.

## 3. The link

`https://<address>/#/federation/<code>`. The code is in base64url and is 81 bytes long: the version (1), the federation (16), the steward's key (32), the invitation's number (8), its secret (24).
It comes after the `#`: the browser sends it to no server.

The secret is never sent. The invited Kino proves that it knows it: `proof` = HMAC-SHA-256 of the text `kino-join-1`, line feed, `fed`, line feed, its identifier, with the secret as the key. That proof is
of no use to anyone else. A link works for 7 days, for one Kino which joins right away, or for several which the steward accepts one by one. An excluded Kino always has to be accepted again.

## 4. The messages

| `kind` | From | `data` | Answer |
|---|---|---|---|
| `look` | Whoever has a link | `fed`, `invite`, `proof` | `name`, `steward`, `members`, `one` |
| `join` | Whoever has a link | the same, and `card` | `state`: `in` with `roster`, or `waiting` |
| `list` | A member, or a Kino waiting | `fed`, `rev` | `state`, and `roster` when it is newer |
| `news` | The steward | `fed`, `roster` | nothing |
| `card` | A member, to the steward | `fed`, `card` | nothing |
| `leave` | A member, to the steward | `fed` | nothing |
| `hello` | A member | `fed` | `protocol` |
| `title` | A member | `fed`, `title` (internal number) | `shared` when that title is shared with that federation |

`status` is 200, 400 (unreadable), 403 (refused), 409 (federation full), 410 (link over, or no longer a member) or 426 (unknown version). **403 never says why**: unknown, blocked, stopped, title not shared or title missing
give the same answer. A message that is not whole, signed and for us gets an HTTP 400 error with no signed answer; too many messages, 429; a `nonce` already seen, 409.

## 5. The list of members

- It only counts when signed by the steward, with a `rev` **greater** than the one we have. An old list therefore never comes back.
- The steward sends it to everyone at each change (`news`). Everyone also asks for it every ten minutes, or every minute while waiting to be accepted. When the steward does not answer, three other members are asked: the
  signature is enough to trust it.
- No longer being in it means being out. Only a new link brings a Kino back.
- `closed` closes the federation for everyone.

## 6. What each Kino does

- **Refuse by default.** A title is only granted to a member present in the list, not blocked, while sharing is not stopped, and when its file is in a ticked library. This is checked at every request.
- **Reach only the public Internet.** An address must be HTTPS with a name. The name is looked up, private addresses are set aside, and no redirect is followed. A member therefore cannot make
  your Kino knock on a door of your network.
- **Limit.** 120 messages a minute for each known Kino, 300 for all strangers together, and 10 a second per address in nginx.

## 7. What this does not protect

- Members see each other's **name**, **address** and identifier. An excluded Kino keeps what it has already seen.
- A member that cannot be reached learns of an exclusion at its next check. Until then, it may still grant **its own** titles to the excluded Kino.
- With Caddy, all visitors from the Internet share the same limit in nginx: someone flooding the door can delay messages. They get nothing.
- There is only one steward. If it disappears, the federation goes on as it is, unable to change members. Several stewards will come later.
- Whoever steals a Kino's key speaks in its name until it is excluded. The key is in the `kino-federation` volume.

## 8. Versions

`v` is the language's number. An unknown field is ignored and an unknown `kind` gets 403: additions are therefore possible without changing the number. An incompatible change takes the next number.
