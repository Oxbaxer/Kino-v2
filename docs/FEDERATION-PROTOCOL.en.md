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
| `catalog` | A member | `fed`, `token`, `since` | What changed: see [the catalogue](#6-the-catalogue) |
| `picture` | A member | `fed`, `what` (`poster` or `back`), `titles` (6 at most) | `pictures`: number → picture in base64. One that is missing, too heavy or not shared is simply left out |
| `fresh` | A member | `fed` | nothing. “There is something new here, come and ask when it suits you” |
| `play` | A member | `fed`, `title`, `episode`, `screen`, `rate`, `audio`, `subs`, `at`, `instead` | A ticket and what the player needs: see [playing](#7-playing) |
| `still` | A member | `fed`, `ticket` | 200 when the loan still holds, otherwise 403 |
| `stop` | A member | `fed`, `ticket` | nothing. Gives the place back and stops the conversion |

`status` is 200, 400 (unreadable), 403 (refused), 406 (no possible format), 409 (federation full, or no room left to play), 410 (link over, or no longer a member), 426 (unknown version) or 503 (not ready yet, ask again). **403 never says why**: unknown, blocked, stopped, title not shared or title missing
give the same answer. A message that is not whole, signed and for us gets an HTTP 400 error with no signed answer; too many messages, 429; a `nonce` already seen, 409.

## 5. The list of members

- It only counts when signed by the steward, with a `rev` **greater** than the one we have. An old list therefore never comes back.
- The steward sends it to everyone at each change (`news`). Everyone also asks for it every ten minutes, or every minute while waiting to be accepted. When the steward does not answer, three other members are asked: the
  signature is enough to trust it.
- No longer being in it means being out. Only a new link brings a Kino back.
- `closed` closes the federation for everyone.

## 6. The catalogue

One asks for what changed since last time, page by page:

| Field of the answer | Meaning |
|---|---|
| `token` | To give back as it is next time. It changes when the shared libraries change, or when the lender made its database again. |
| `from`, `to` | From which number to which number this page goes. Ask again with `since` = `to`. |
| `titles` | New or changed titles: 200 at most, about 300 KB. |
| `gone` | The numbers of titles taken away. A title that was never shared is not in it. |
| `more` | There is another page. |

When `from` is 0, the lender starts again from the beginning: at the end, what was not told again disappears. A 403 erases everything that Kino lent to that federation. Without an answer, we keep what we have.

A title: `id` (32 hexadecimal digits), `kind` (`film` or `serie`), `title`, `original`, `year`, `line` (summary), `genres`, `by`, `cast`, `cert` (age rating, such as `FR-12`), `mins`, `added` (milliseconds), `tmdb`, `imdb`, `width`, `range` (`dv`,
`hdr` or empty), `audio` and `subs` (language codes), `colour`, `poster` and `back` (a mark that changes with the picture), `seasons`: `[[season, [[episode, name, minutes], …]], …]`.

The receiver trusts nothing: every field is checked and shortened, a malformed title is ignored, and a picture is only kept if it is one. It keeps at most 20,000 titles and 80 MB per Kino and per federation.

## 7. Playing

`play` asks to play a title. In `data`: `title` (its number), `episode` (`[season, episode]` for a series), `screen` (what the screen can play, in the shape of a Jellyfin `DeviceProfile`), `rate` (bits per
second at most), `audio` and `subs` (track numbers, -1 for no subtitles), `at` (the second to start from), `instead` (the ticket this one replaces, which keeps its place).

| Field of the answer | Meaning |
|---|---|
| `ticket` | 32 bytes in base64url. It opens only that title, for that Kino. |
| `mode`, `box` | `file`: the file as it is, with its format (`mp4`, `mkv`…); `hls`: pieces. |
| `seconds`, `width` | The length, and the width of the picture. |
| `audio`, `subs` | The tracks: `index`, `lang`, `codec`, `default`, then `channels`, or `forced`, `sdh`, `image` and `how`. |
| `chapters`, `marks` | `[second, name]`, and `[kind, start, end]` for intros and credits. |

Pieces are then asked for with `GET https://<address>/federation/play/<piece>`, with the ticket in the `X-Kino-Ticket` header. These requests are not signed: the ticket is enough.

| Piece | Content |
|---|---|
| `file` | The file, whole or in part (`Range`) |
| `master.m3u8`, `main.m3u8` | The HLS lists, rewritten: no Jellyfin address is in them |
| `seg/init.mp4`, `seg/<n>.ts`, `seg/<n>.mp4` | The pieces in the list |
| `sub/<n>.vtt` | Text subtitles |

- **Every piece is checked** before it leaves; a file is, every 4 MB. The sharing is looked at each time, and the title's presence in a ticked library every 15 seconds at most. A refusal is always a 404.
- **A place** is held by what is playing, and given back by `stop` or after 3 minutes of silence. The ticket still works for 6 hours if there is room. It is only in memory: a restart of the lender forgets it.
- **The one who watches** sends `still` every minute, when a piece is missing, and when the lender says `fresh`.
- **The browser** only gets addresses of its own Kino, `/federation-play/<code>/<piece>`. Its Kino reaches the other, over verified HTTPS, and only passes on known types: video, list or subtitles. It reads the lists and writes them again: they can only name pieces of that film.
- **The limits** (films at once, speed, conversion) are the lender's, per federation.

## 8. What each Kino does

- **Refuse by default.** A title is only granted to a member present in the list, not blocked, while sharing is not stopped, and when its file is in a ticked library. This is checked at every request.
- **Reach only the public Internet.** An address must be HTTPS with a name. The name is looked up, private addresses are set aside, and no redirect is followed. A member therefore cannot make
  your Kino knock on a door of your network.
- **Limit.** 240 messages a minute for each known Kino, 300 for all strangers together, and 10 a second per address in nginx. For pieces of films: 50 a second per address.

## 9. What this does not protect

- **A film being watched can be recorded** by the Kino that receives it, if it was modified to do so. As anywhere, what is shown can be copied. Only link up with people you trust.
- Cutting stops what is sent, not what the other player has already received: the film may go on for a while.
- The lender knows which Kino plays which title, and when. It does not know who.
- Members see each other's **name**, **address** and identifier. An excluded Kino keeps what it has already seen; an honest one erases it at once.
- A Kino without an address cannot be told: it asks every two minutes. A title taken away may therefore stay on its pages for that long.
- The address of a picture, once given to a person of this Kino, works as long as the title is lent.
- A member that cannot be reached learns of an exclusion at its next check. Until then, it may still grant **its own** titles to the excluded Kino.
- With Caddy, all visitors from the Internet share the same limit in nginx: someone flooding the door can delay messages. They get nothing.
- There is only one steward. If it disappears, the federation goes on as it is, unable to change members. Several stewards will come later.
- Whoever steals a Kino's key speaks in its name until it is excluded. The key is in the `kino-federation` volume.

## 10. Versions

`v` is the language's number. An unknown field is ignored and an unknown `kind` gets 403: additions are therefore possible without changing the number. An incompatible change takes the next number.
