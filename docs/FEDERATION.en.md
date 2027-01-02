# Federation: Kinos linked together

🇫🇷 [En français](FEDERATION.md)

**As of 2 January 2027:** Kinos can **link up** (stage 1), **see each other's titles** (stage 2) and **play them** (stage 3). Everyone chooses what they share and how much they lend, and can stop, block or leave.
A film that several Kinos have does not offer all its copies yet: that is stage 4. Step by step: [the guide](../README.en.md#link-your-kino-to-others-federation). The language, for developers: [how Kinos talk to each other](FEDERATION-PROTOCOL.en.md).

## The idea

Independent Kinos, in different people's homes, choose to show each other part of their catalogue. Each keeps its server, its accounts and its rules,
and leaves whenever it wants. For the person watching, there is nothing new to learn: they have more titles, marked “At Sam's”.

Kino is meant for many people who do not know each other. Federation is therefore designed from the start for **thousands of Kinos and a great many separate
federations**, not for two friends. A single federation must be able to gather about a hundred Kinos without slowing down.

## The principles

1. **Your Kino first.** A title you have is played from your place. If all the others go off, nothing changes for your collection.
2. **Nothing is shared by default.** The administrator ticks the libraries, federation by federation.
3. **Look, don't touch.** Another Kino can neither change, nor delete, nor download to keep.
4. **What is shared with you is not shared further.** A Kino shows others only its own files.
5. **No central server.** The Kino project hosts nothing, sees nothing and can cut nothing off.
6. **As little as possible leaves your home.** The other side sees that a title is played from your Kino, never by whom.
7. **A public, numbered language.** The way Kinos talk to each other is [documented](FEDERATION-PROTOCOL.en.md), so that different versions get along.

## How it works

**One identity per Kino.** Each Kino creates a secret signature for itself. It is recognised by that, not by its address: it can change provider, name or device and stay a member.

**Join with a link.** The administrator creates a federation (“The family”, “The film club”) and sends a link. The other person pastes it into their Kino, sees whom they are joining,
chooses what to share, and that's it. The list of members is signed and passed between them: no need to link to each one separately. One or several stewards
accept and exclude. Anyone can also block a Kino, or leave the federation, without asking anybody.

**A separate door.** Other Kinos never reach the Jellyfin server. They go through a door that checks their signature, then checks **for every request** that
the title is in a library shared with their federation. Everything else is refused. The trial showed that this door is essential: see below.

**A catalogue kept at home.** Each Kino receives the list of shared titles and keeps it in a small local database. After that it only asks for what changed. Pages read
that database: the home page stays fast, even if members are slow or off. What travels: title, summary, genres, year, age rating, director, actors, quality, languages, list of episodes. Never
where the files are, nor who watches what. Posters come when a page shows them, and are then kept (300 MB at most).

**The video.** It leaves the Kino that has the file, goes through yours, then reaches your screen. Keys stay out of the browser, and the phone, the TV and the Chromecast
need to know nothing about the federation. Away from home, this detour also uses your own connection: direct playback will come later (stage 6).

**A question for every piece.** A film leaves in pieces of a few seconds, or of 4 MB. Before each one, the lending Kino checks that the sharing still holds. Yours only receives a ticket, which opens that film
and nothing else; your browser sees neither that ticket nor the other Kino's address.

## A film present on several servers

It appears **only once**. Kino recognises a film by its TMDb or IMDb number, not by its name, which changes between languages. Without a number, it is not merged: a
duplicate is better than a mistake.

Kino chooses the copy to play in this order:

1. yours, if you have one;
2. one on a Kino that can be reached right now;
3. one your screen plays without conversion, over a connection that can keep up;
4. the best picture, with your language;
5. the least busy Kino, to share the effort.

On the title's page, “Version” lets you choose yourself: “4K HDR · at Sam's”, “1080p · at yours”. If a copy stops answering, Kino offers to resume at the same point on another.

## A series filled differently on each server

Series are merged **episode by episode**:

| | Yours | Sam's | Alex's | What you see |
|---|---|---|---|---|
| Season 1 | 1 to 10 | 1 to 10 | | 1 to 10, played from yours |
| Season 2 | 1 to 4 | 1 to 8 | 5 to 10 | 1 to 4 from yours, 5 to 8 from Sam's or Alex's, 9 and 10 from Alex's |
| Season 3 | | | 1 to 10 | 1 to 10 from Alex's |

Episodes follow on from one server to the next. Kino keeps the same source between episodes when it can, so that the picture or the voices do not change. An episode nobody has is
marked as missing.

**The trap: a series cut up differently**, like some anime (47 episodes in one season here, in three seasons there). Kino compares each episode's own number, then season and episode, then the
air date. If these clues disagree, **it does not mix them**: the page offers “At yours” or “At Sam's”, each with its own seasons. An administrator can correct it, and Kino remembers.

## The other questions

| Question | Answer |
|---|---|
| Where do resume points and watched marks go? | At yours, by title and not by file. If the film reaches your library one day, you resume at the same point. The diary only notes your own titles for now. |
| A Kino is off? | Its titles are greyed out. After a few days, they leave the home page. |
| Someone stops sharing? | Nothing more leaves, even in the middle of a film. Your player finishes what it had already received, then stops. Your resume point stays. |
| How many films at a time? | Each administrator sets a number and a speed, per federation and per Kino. That is how they keep room for their own home: Kino does not slow a loan down by itself. |
| Who converts the video? | The one who has the file. They may refuse, which matters on a small NAS. |
| And children? | Your Kino's age limits apply everywhere. A title with no known age rating is hidden from them. |
| And requests? | Wishes says “Already available at Sam's” before offering a download. |
| Keep a title offline? | No: that would be a copy. |
| A member misbehaves? | Limits, blocking by any member, exclusion by a steward, and a log of what was played from each Kino. |
| A Kino is hacked? | Its signature is refused everywhere as soon as it is excluded. It only ever saw the shared libraries. |

## What the trial showed

Two real, isolated Jellyfin servers, a simulated Internet line between them with its delay, and the trial door and relay ([docker/federation](../docker/federation/README.md)).

| Question | Measure |
|---|---|
| Play, seek, convert, show subtitles across two Kinos? | It all works. |
| Does the detour through one's own Kino slow things down? | No: 117 ms instead of 113 to seek in a film, with a 100 ms round trip between the homes. |
| Does a title that is not shared stay closed? | Through the door, yes. **With Jellyfin alone, no**: it gives a video to whoever knows its internal number, even without an account. |
| Does cutting work during a film? | Yes, with the door. Only disabling the account in Jellyfin did not stop the video. |
| Do keys reach the browser? | No, neither in addresses nor in answers. |
| What does the relay cost? | There is speed to spare (over 2,000 Mbit/s), but a relay in Node grows to 160 MB of memory with 30 viewers. Too much for a NAS. |
| A hundred Kinos of 2,000 titles? | 188,000 copies fit in 35 MB. A search takes 13 ms, and a member leaving 46 ms. |

What we take from it:

- **the door is mandatory**, and decides title by title;
- **nginx will carry the video**, and the service will only decide whether it is allowed;
- **sorting happens on the server**, in a local database. Loading the whole catalogue into the page, as today, would not hold at a hundred Kinos.

Since version 2027.01.02.2, Kino already makes this check for its own users ([security](TECHNICAL.md#7-security)).

**Stage 2, measured** with Kino's real catalogue ([catalogue.mjs](../docker/federation/catalogue.mjs), on a PC): 100 Kinos, 200,000 copies, 22,700 different films offered.

| Question | Measure |
|---|---|
| Preparing the home page? | 38 ms the first time, 9 ms after that. |
| Opening Films, or changing the order? | 30 to 50 ms. |
| Searching? | 180 to 240 ms the first time. |
| Disk space, memory? | 330 MB and 180 MB. With three Kinos, the service fits in 25 MB of memory. |

**Stage 3, measured** between three real Kinos on a PC, with small trial films:

| Question | Measure |
|---|---|
| First picture of a converted film? | 1.4 to 1.7 seconds. |
| Does the transport slow things down? | No: over 1,200 Mbit/s with no speed limit. |

Not tried yet: a real connection between two homes, a phone, a TV, a graphics card, a NAS, and a hundred real Kinos (the measure covers their catalogue only; three real Kinos were linked).

## The real difficulties

1. **Being reachable.** To lend, a Kino must be reached from the Internet, so with a configured Internet box. Too many people would stop there. A Kino that cannot be reached must be able to open the link itself
   towards a member that can, with nothing to set. This is essential for the general public, so it comes before large federations.
2. **The upload speed** of the one who lends. A 1080p film often needs 5 to 15 Mbit/s, a 4K film 50 and more.
3. **The law.** Giving other households access to protected films is mostly not allowed without the rights holders' consent, and private-copy exceptions probably do not cover it. A federation is
   perfectly suited to films you hold the rights to, freely licensed films and the public domain. Kino will say so when sharing, will stay by invitation and will not offer a public directory of catalogues. Legal
   advice is needed before opening the feature to everyone.

## The plan

| Stage | Contents | Done when | State |
|---|---|---|---|
| **0. The trial** | Two Kinos, a door, a relay, measures | We know whether the idea holds | **Done** |
| **1. Link** | Each Kino's signature, a link to join, the list of members, an Administration › Federation page, the door, cutting and blocking. Public description of the language | An unshared title is refused, cutting works at once, security review done | **Done** |
| **2. See** | Local database, partial updates, “At Sam's”, “Only mine” filter, age limits | 100 simulated Kinos, without slowing the home page | **Done** |
| **3. Watch** | Playback through nginx, resume and watched marks kept at home, limits on films and speed, web, Android and TV | A film started on the phone resumes on the TV | **Done** |
| **4. Merge** | One entry per film, series episode by episode, choice of source, different season layouts | The table above works | |
| **5. No router to configure** | Link opened by the Kino that cannot be reached | A non-technical person joins with a link and sets nothing else | |
| **6. At scale** | Several stewards, log, direct playback, resuming on another source, “Already available” in Wishes | 100 Kinos in a federation, a member excluded in one click | |

## What was chosen

1. **Other people's titles are mixed with yours**, with a mention under the poster and a filter, “Only mine”, which Kino remembers for each person.
2. **Administrators see the federation; they open it to the others account by account.** An account that follows blocked or allowed words (Jellyfin's “tags”) does not see it: other Kinos do not have the
   same words, so nothing could be promised.
