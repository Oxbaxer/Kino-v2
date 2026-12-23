# Kino v2 design direction

One idea: **the film is the room.** The title in focus fills the background, blurred and tinted. The interface is a few
pieces of glass floating above it. Everything else gets out of the way.

## Principles

1. **Picture first.** Artwork and type carry the page. Interface chrome is glass, and glass is used only for what floats
   above the picture: the menu, buttons, the player dock, sheets and dialogs. Never for content, never on every card.
2. **One material.** The four themes of Kino v1 become one glass material with three tiers (below). A theme can come back
   later as a tint, not as a different interface.
3. **Motion explains.** Every animation either says where something went (a poster becomes the title page), confirms an
   action (the lens slides to the chosen tab), or shows state (the room changes colour with the focus). Decoration that
   does none of these is cut.
4. **Responsiveness beats smoothness.** Focus feedback lands in under 120 ms; nothing in the path of a remote press takes
   more than 450 ms.
5. **Simple for everyone.** One primary action per screen (« Lecture »), French words rather than icons where it matters,
   and the same behaviour with a mouse, a finger, a keyboard and a TV remote.

## Glass

Built in tiers, the cheapest first (`web/css/glass.css`):

| Tier | What it is | Where |
|---|---|---|
| **Léger** (default) | `backdrop-filter: blur(26px) saturate(170%)`, a fill tinted by the room, a 1 px rim, a lit top edge and a soft specular light that follows the pointer | PCs, phones |
| **Intense** | Adds real refraction: an SVG `feDisplacementMap` inside `backdrop-filter`, so the picture bends at the edges | Chromium only (tested at start), opt-in |
| **Opaque** | No blur; solid surfaces tinted by the room; no grain | Weak TV boxes (chosen automatically), `prefers-reduced-transparency`, and anyone who picks it |

Rules: at most a handful of glass surfaces on screen; never animate the blur radius; text on glass sits on a tint dark
enough for 4.5:1 contrast at its worst; `prefers-contrast: more` and forced colours get solid borders.
Tiles that are content (journal, server cards, people, requests) are blurred glass too, but without the light that
follows the pointer: repainting it over many large blurred tiles left bright stripes in Chromium. Elsewhere the light
fades by its strength (`--lit`), never as a layer of its own.

## Colour and type

- A deep neutral room (`#07080b`) and warm ink (`#f5f3ef`), with three levels of ink for hierarchy.
- **The accent is the film.** `--amb` and `--amb2` are registered CSS properties, so the room glides from one title's
  palette to the next (900 ms) instead of jumping.
- One family: the system's variable display face (Segoe UI Variable on Windows, SF Pro on Apple, Inter elsewhere).
  Very large, tight titles (`clamp(44px, 6.4vw, 104px)`, tracking -0.045em); small uppercase eyebrows for metadata.

## Motion

Tokens in `web/css/tokens.css`; springs in `web/js/spring.js`.

- **Springs without a library.** `spring.js` solves a damped spring and samples it into a CSS `linear()` easing, so
  transitions feel physical while running on the compositor. Presets: *snappy* (menus, buttons), *gentle* (cards,
  sheets, pages), *bouncy* (focus pop on posters).
- **Page changes** use the View Transitions API: a cross-fade with a slight scale, and the clicked poster morphs into
  the title page's poster.
- **Scroll-driven animations** (`animation-timeline`) fade the logo as you scroll and lift shelves into view, with no
  JavaScript. Browsers without them simply show everything.
- **Enter and leave** of popovers, the search and the player's sheet use `@starting-style` (no JavaScript).
- Only `transform` and `opacity` are animated. Shadows have their own layer whose opacity changes.
- **« Réduit »**: `prefers-reduced-motion` or the Ambiance setting turns travel into short fades and stops the slow
  drift of the artwork.

## Home

- Five featured titles take turns at the top (`home.js`). The active dot fills over 8 s, then the next title comes:
  the words leave upward, the picture cross-fades, the room changes colour. Hovering or focusing the top pauses the
  fill, so the title being read never changes under the eyes. With « Réduit », nothing turns by itself; the dots
  still choose.
- « Reprendre » shows wide 16:9 stills (the episode's still for a series) with what is left, and plays at once;
  « Infos » opens the title page.

## Series

- The main button says where you are: « Reprendre · S2 É4 » or « Commencer · S1 É1 ».
- Episodes are wide 16:9 stills in one strip. Seen ones are dimmed with a check; the next one is ringed in the
  series' colour with « À suivre », and the strip opens on it. A started one shows « Il reste 11 min ».
- The season picker is the same glass lens as everywhere; changing season slides the strip in the direction of travel.
- In the player, the last 20 seconds show a glass card « Épisode suivant · Dans 7 s » with « Lire maintenant »; the
  picture dips to black and the next episode starts. Leaving saves where you are, and the page follows.

## Films

- Under the summary: how long is left and when the film ends if started now (« Il reste 48 min · Fin à 0 h 14 »),
  refreshed every 30 s.
- Picture, sound and subtitles in plain words in one glass panel, instead of a row of codec badges.
- When a film exists in several files, « Version » offers them by what they are for (« Le meilleur, pour la télé »,
  « Plus léger, hors de la maison »), with their size; the choice is kept per film.
- « Vu » beside « Ma liste »; « Du même réalisateur » before « Dans le même esprit ».

## Films and Séries pages

- Quick filters by what the viewer did (« Pas encore vus », « Commencés »; for series « En cours », « Pas commencées »)
  and by what the film is (« Moins de 2 h », « 4K HDR »), then genres, then « Trier par » (Récents, Année, Titre,
  Durée). A count says « 11 films sur 16 ».
- Changing any of them: the page stays still, each poster glides to its new place, newcomers grow in, leavers fade.
- The choice is kept for the session, so Back from a title page finds the page as it was left.
- « Au hasard » lights a poster among those shown, then opens it (the poster morphs into the title page).
- Seen films carry a small check; names stay aligned whether a film is started or not.

## Souhaits

- A fifth tab. « Catalogue »: a search field, « Tendances de la semaine » (a shelf to drag), « Par genre ». A poster
  already asked for carries its state (« Demandé », « En téléchargement », « Disponible », « Refusé »).
- A poster opens a glass sheet over the page (a bottom sheet on phones): the title, its summary, the seasons of a
  series (« Toute la série » or ticked seasons; the button says « Demander la saison 4 »), « Demander ». The button
  turns into « Demandé ✓ », the sheet closes, the count on « Mes demandes » pops.
- « Mes demandes »: each request with four steps (Demandé, Accepté, Téléchargement, Disponible), a bar while it
  downloads, what is left, a plain reason when refused; a row pops when its state changes. On phones only the dots stay.
- In the mockup a new request moves on by itself in about 40 s, so it can be watched.

## Streaming platforms

Souhaits opens on « Plateformes de streaming »: a tile per platform with its name, how many films and series, and
three of its posters fanned out (they open a little more when pointed at). No brand logo or colour: a tile is tinted
by its own titles. A platform has its page (`#/souhaits/plateforme/<key>`): Tout / Films / Séries and Populaires /
Récents / Anciens; the posters glide to their new places. Which title is on which platform is invented in the demo.

## Ma liste

- A summary (« 6 titres · 8 h 53 de films à voir », what is left of started films).
- « Pour ce soir »: Tout, Moins de 1 h 45, Moins de 2 h 30. What does not fit dims and shrinks a little, nothing
  disappears (a series counts one episode, a film what is left of it).
- The viewer's own order: drag a poster with the mouse, the others make room as it passes (each glides from where it
  was). On touch screens and with a remote, « Ranger » shows arrows under each poster.
- « × » on a poster removes it; the others close the gap, and « Annuler » in the message at the bottom puts it back
  in its place for 5 s.

## Journal

`#/journal` (from « Ma liste » and « Qui regarde ? »): what the profile in use has watched, month by month
(`journal.js`, `kino2.journal` per profile). On top, the year in plain figures (films, hours, the director and the
genre seen most, shown only from twice); the wall of the year's posters, oldest first; then each month, newest first:
the day, the poster, the film, stars (pointing shows what a star would give; the same star again clears it) and « Un
mot sur ce film… », saved as you type. Pressing « Vu » on a film page writes it here with today's date; pressing it
again the same day takes it back, older entries stay. The room takes the colours of the entry in hand. A film page
recalls its latest entry under the timing (« Dans ton journal · vu le 18 décembre », stars, the word), linked to the
journal.

## Lecture : grand texte, contraste renforcé

Ambiance › Lecture (`read.css`, `html[data-text]` and `html[data-contrast]`, `kino2.text`, `kino2.contrast`, set by
app.js): « Grand texte » raises every text token and the small labels written in pixels (the phone's tab bar keeps its
size: no room); « Renforcé » makes secondary text nearly white, glass darker and less saturated, edges and focus rings
stronger, the room behind calmer. A device that asks for more contrast starts with « Renforcé ».

## Bande-annonce

Every title page has « Bande-annonce ». It opens the player in trailer mode (`player.js` `{ trailer: true }`):
« Bande-annonce » above the title, 2 min 30, a cut to another shot every 3.2 s (stills in the mockup), no chapters, and
« Regarder le film » / « Regarder la série » in the top bar. At the end the picture dims, that button turns white and
takes the focus; it starts the film (or the series where the profile is) in the same player. Back returns focus to
« Bande-annonce ».

## Chapitres

In the player (`chapters.js`): small gaps on the bar mark where each chapter starts; hovering the bar with a mouse
shows a still, the chapter's name and the time there; a « Chapitres » button opens a strip of 16:9 stills (number,
name, start time, the current one ringed and focused) and choosing one jumps there with its name in a short tip. Escape
closes the strip first. Films get 9 chapters, episodes 6, the last being « Générique de fin »; made up from the length
in the mockup (pure `of`, `at`), read from the file on a real server.

On a real server the stills are the film's own (`previews.js`): Jellyfin cuts them at night, many to a sheet, and a sheet is
fetched once, only when somebody looks there. They show while hovering, dragging (the film jumps once, on release) and moving
with the keys. Without them, only the name and the time. The Android app does the same (`SeekPreview.java`).

« Passer le générique » (`skips.js`, pure `kind`, `ranges`, `at`): offered during a chapter the file names Intro, Opening or
Recap (8 s to 5 min, first half), and « Épisode suivant » during the end credits. Alone on the picture for 10 s (Enter or OK
takes it), then only with the controls. S on a keyboard. For files without named chapters, Administration › Options adds the
extension Intro Skipper (`gestion/admin/openings.js`); the player reads what it found from `/MediaSegments`, after the file's
own names and only in a plausible place (credits in the last 40 %).

## Écran de veille

After 5 or 15 minutes without a touch (Ambiance › Écran de veille: 5 min / 15 min / Jamais, `kino2.saver`; « Essayer
maintenant » shows it at once), `saver.js` shows the library's pictures one after the other, each cross-fading and
drifting slowly over 9 s, with « Un film de … · year », the title, its line, and the time in a corner. Only titles
the profile may see. Any key, click or movement brings Kino back, and that first touch does nothing else. Never during
a film or an open window.

## Diffuser sur un écran

In the player, a cast button (`cast.js`) opens a glass list: « Recherche des écrans de la maison… » with a spinner,
then the house's screens (Télé du salon · Kino, best picture and Atmos; Chromecast de la chambre) and « Cet appareil ».
Choosing a screen blurs and dims the picture under a card « En cours sur Télé du salon · Cet appareil sert de
télécommande »; the button turns white; pause, ±10 s and the bar still work; subtitles show on the other screen. The
next episode stays on that screen; « Cet appareil » brings it back; closing the player forgets it. Simulated.

## Code de la maison

A profile can be locked (Enfants by default; rights.js `lock`, never the owner). Choosing another profile from it
opens a pad (`lock.js`): four dots, big round keys (touch, mouse, digits on the keyboard, a remote), the dots shake on a
wrong code, « Ce n'est pas le bon code. », and after 5 wrong tries the pad dims for 30 s with a countdown. Cancel keeps
the profile. In Serveur › Personnes: a switch per profile and « Code de la maison » (4 digits, explained in French if
wrong). Kept on this device (`kino2.lock`); the mockup starts at 1234. Pure `check` and `validCode`.

## Mes préférences

`#/preferences` (`prefs.js`, `kino2.prefs` per profile; linked from « Qui regarde ? »): the sound preferred (Français or
version originale), subtitles (never, only in original version, always) with one sentence saying how a film will start,
their size and style (shadow, band, yellow) shown live on a still, and « Lancer l'épisode suivant tout seul ». The
player starts with these tracks and that subtitle look; without the next episode on its own, an episode stops at its
end and the card says « À toi de choisir ». Pure `startTracks`.

## Notifications

A bell in the dock (`notices.js`) with a red count of unread notices; it swings when a new one comes. Its panel
shares the Ambiance popover's place and motion: a request that arrived or was refused (live, from catalogue.js), a new
episode, an invitation to watch together (demo, owner only), each with its poster and when (« il y a 40 min »,
« hier »). Unread ones are bold with a red dot; touching one goes to it and marks it read; « Tout marquer comme lu ».
Read notices are kept per profile (`kino2.notices.read`); titles a profile may not see give no notice.

## Que regarder ce soir ?

On the home page, under « Reprendre », a banner « Pas d'idée pour ce soir ? » opens a sheet (`tonight.js`): three
questions, one at a time, each answered by one tap (how much time; what mood: rire, frissonner, être ému, voyager,
surprends-moi; something new or a film already loved, from the journal's 4 and 5 stars), « ‹ Question précédente » to
go back. Then one title with its reasons as checks (length and when it ends, the genres that match the mood, unseen or
loved), « Lancer », « Voir la fiche », « Une autre idée » while there are others, « Recommencer ». Only titles the
profile may see; an evening favours a whole film; a series counts one episode. Pure `suggest`.

## Téléchargés (offline)

On a film page, the ↓ button (`offline.js`, `kino2.offline` per profile) asks for a quality with its size (Haute,
Standard, Économie; a size that does not fit says « pas assez de place ») and how much room is left. While it comes
down the button is a ring that fills, then a check that pops; pressed again it opens « Téléchargés » (`#/telecharges`,
linked from Ma liste): the device's space as one bar (other apps, Kino, free), each film with its progress and time
left, « Lecture » once it is there, a bin to remove it (the row slides away, the space bar follows), and two switches
(Wi-Fi only; remove a film once seen). Downloads are simulated.

## Serveur › Réglages

The third tab (`admin-settings.js`, `kino2.server`): six cards, each choice with one plain sentence under it saying
what it does, repeated in the toast. Demandes (« Je valide : » Chaque demande / Toutes (sauf administrateurs) / Aucune;
be told when one arrives), Image hors de la maison (Automatique, Haute 1080p, Moyenne 720p, Économie, with the
connection each needs), Sauvegarde (each night, at 2, 3 or 4 h, « Sauvegarder maintenant »), Mises à jour (on their
own at night), Accès hors de la maison (on or off, the address it answers at), Place sur le disque (warn under 25,
50 or 100 Go; make room on its own, keeping « Ma liste »).

## Regarder ensemble

On a title page, the two-people button opens a sheet (`together.js`): the other profiles of the house, one tap to
choose (a profile set to « tout public seulement » cannot be chosen for another title: « Pas pour ce profil »),
« Inviter », each one turns « En attente… » then « Prêt ✓ » (simulated), and « Lancer pour tout le monde » (or « avec
1 personne » while the others are not ready yet). In the player, a glass bar shows who watches with four reactions
(❤️ 😂 😮 😢) that float up the picture with the face of who sent them; others react now and then (demo). A pause, a
restart or a jump says « … pour tout le monde ». On phones the bar sits under the title.

## Dragging and movement

- A shelf dragged with the mouse follows the hand, then glides with a spring of its own (`drag.js`) and stops exactly
  on a poster. The browser's snapping is off for the whole gesture and comes back only once the row rests on a snap
  point, so it never corrects the row with a jump.
- The spring keeps its own clock: a slow or dropped frame slows the glide down instead of skipping ahead.
- A season change places the strip at once while the cards are still hidden, then slides them in with snapping off
  (the browser would otherwise follow the moving cards and cancel the slide).

## Remote control

`web/js/focus.js` moves the focus to the nearest element in the direction pressed (closer along the axis, aligned across
it). Focus is a 3 px white ring plus the poster's spring lift, visible from a sofa. Back / Escape closes what is open.

## « Télé » screen mode

Ambiance › Écran › « Télé » (chosen by itself on a TV box, `tv.css`): larger type, buttons and posters, no pointer
and no hover, the focused poster grows (×1.12) with a white ring and a glow in the room's colour while its neighbours
step back, the row keeps the focus near its middle, each page puts the focus on its first control, and a legend at
the bottom says which keys do what.

## Qui regarde ?

The avatar opens « Qui regarde ? » (`profiles.js`): big round faces, the one in use marked. Choosing one flies its
circle into the corner (one View Transition name, `me-avatar`, given to the chosen face and then to the dock's avatar)
and opens the home page. Each profile keeps its own list, what it has seen, where it is in each series, its chosen
versions and its requests (`store.js`: the owner keeps the plain keys, another profile adds its id; changing profile
fires `kino:profile` and every module reads its data again). « Reprendre » is the profile's own. Only the owner's profile shows the way to « Serveur »; another profile asking for it is told
plainly who sees it.

## Serveur (the owner's page)

Reached from « Qui regarde ? » on the owner's profile (`admin.js`, `admin.css`). One sentence at the top says whether all is well and how many
requests wait. Cards: the library and the disk (one bar, the numbers in words, « la place pour environ 90 films en
4K »), who is watching what and how (« Image d'origine » or « Adaptée au réseau »), the state of each part in plain
words, updates. « Demandes à valider »: « Valider » folds the row away and the title appears at the top of
« Téléchargements »; « Refuser » opens three plain reasons the person will see. Downloads move live and glow once when
they arrive. Demo data, nothing sent anywhere.

Only administrators see « Serveur », reached by its own shield button beside search, Ambiance and the avatar (lit while on its pages) (`rights.js`, `kino2.people`, shared by every profile): the owner always is one
and may name others in « Personnes »; another profile asking for the page is told plainly who sees it.

« Personnes » (second tab): a card per profile with plain switches (« Administrateur : voit et règle la page
Serveur », « Peut demander des films et des séries »,
« Peut regarder hors de la maison », « Films et séries tout public seulement ») and « Regarder jusqu'à » (Sans
limite, 21 h, 22 h); one sentence under the name sums it up. « Inviter quelqu'un » makes a one-time link valid 7
days, with « Copier ». The switches apply at once: « tout public seulement » keeps only the titles marked for all
ages everywhere (home, Films, Séries, search, Ma liste, catalogue; a title page says « Pas pour ce profil »), and a
profile that does not ask sees « Demande à un adulte de la maison » instead of « Demander ».

## With a real server

The same pages and controls, fed by Jellyfin and Kino's services. Pure logic lives in `live-library.js`, `live-journal.js`,
`live-list.js`, `live-wishes.js` and `links.js` so Node can test it.

- **Home**: « À suivre » (next episode), then only the shelves that have something in them: added recently, this week, best rated, most
  watched, never seen, under 1 h 30, family. The room takes the poster's average colour. IMDb and Rotten Tomatoes stay small.
- **Ma liste** is the server playlist « À voir », shared with Kino v1; the order stays on the device.
- **Journal** is Kino v1's own journal on the server. « Modifier » under an entry: date, where, remove (asked twice). A film
  watched to nine tenths enters by itself. A film that left the library keeps its entry.
- **Souhaits** and the bell read the requests service. A series page leads to « Demander d'autres épisodes »; the search offers the catalogue.
- **Carte des liens** (`#/liens/titre/<id>`, `#/liens/personne/<name>`): one poster in the middle, what it shares with the others around it,
  and the same thing in words below. On a phone only the words: a circle of posters does not fit.
- **Mon image**: twelve drawings, or a photo framed by hand; the place, date and device in it are removed.
- **Player keys**: N / P next and previous episode, C subtitles, G / H subtitles earlier or later by half a second, F full screen, M mute, A tracks,
  + / − volume, and the media keys of a remote. With the controls hidden, left and right jump ten seconds; shown, the arrows move between buttons.
- **A finger on the picture**: one tap shows or hides the controls, two on a side jump ten seconds. The volume slider is for a mouse only.
- **A lost connection** is tried again three times from the same place, then the player says so with « Réessayer ». A file the device cannot read leads to
  the quality menu.
- **A series** (`episodes.js`): the next episode follows the last one watched; bonus videos come last. The round check on a picture marks an episode.
- A change the server refuses is taken back on screen and said in one sentence.

## « Réduire »: the film in a corner

A button in the player (or I) sends the film to a corner; the page is usable again, the film goes on from page to page. The picture brings
it back, as does asking for the same title. An episode chains there; a film that ends gives the corner back. Not offered on a TV, for a
trailer, or in a shared viewing. While another screen plays, the corner is its remote control. The window over other programs is a button of the corner (`corner.css`).

## Mon accueil

In « Mes préférences »: a switch and two arrows per row, per profile (`home-order.js`). A row Kino adds later appears beside its usual
neighbour. Subtitles there: size, style, background, font, height, with a preview; the height chosen in the player is remembered.
On a real server the preferred sound and subtitles are looked for among the file's own tracks, unless this title already has a choice.

## Kept on the device

« Télécharger » on a series offers its whole seasons first, then each episode (`live-copies.js`). The languages chosen apply to every
episode that has them. « Téléchargés » groups the episodes under their series, with the picture kept with the copy (`copy-store.js`);
the next kept episode follows by itself. `offline-sw.js` keeps Kino's own files from the first visit and refreshes them at each one.

## People, the shield, the app

- **A person** (`person.js`): the photo over the initials wherever a name is shown; years, country and biography on their page
  (Explorer, Carte des liens). Without a photo the initials stay.
- **The shield's light** (`live-health.js`): amber or red when the server's health has a point not seen yet. « État du serveur » puts it out.
- **Kino as an app** (`manifest.webmanifest`, `icons/`, `install.js`): « Mes préférences » has the button, or the steps when the browser has none.

## Inside the Android app

Sent to a Chromecast, an episode takes up to 20 following ones with it (`next` in `startClassicCast`): the Chromecast chains them by itself, phone asleep, and the app's `cast` events let the page tell the server what was seen.
`live-native.js`, only when the app gives `window.KinoNative`. The pages stay the v2; films, episodes and the app's own copies play in the app's player, which gets
the profile's sound, subtitles and their look, the v2 quality names, the chapters and an accent taken from the poster. A shared viewing, a trailer or a file the
app cannot read (after two simpler forms) stays in the page's player. Back closes what is open, then goes back a page, and leaves only from the home page.
A film sent to another screen leaves a small bar over the pages, its remote control. « Mes préférences » has the update and the server; in a browser it offers
the app when the server has it (`/tv/version.json`). On a TV nothing is downloaded.

## First installation

`live-setup.js`, on the same glass panel as the sign-in. While the server starts, « Kino démarre » waits as long as needed. Then the main account, then what each folder of `/media` holds (guessed from its name), then
the work, one line per step. A step that fails turns red and « Réessayer » goes on from it; « Retour » allows another password or other folders until
the server is closed to newcomers, and a library no longer wanted is taken away. An empty library shows « Tes films arrivent » with the number
of titles found; it opens by itself when that number stops growing.

## Two languages

The French written in the code is the key: `tr('Reprendre')`, `tr('Il reste {t}', { t })`, `trn(count, 'one', 'many')`.
`web/js/i18n.js` is the engine (shared with `gestion/`), `web/js/lang.js` serves the pages, `web/js/lang-en.js` holds their
English and is read only in English. The shared scripts and the administration keep `t()` and `gestion/i18n/en-*.js`,
because a word can need another English there. A word with two meanings carries a context: `tr('Lecture|droits')`.
`tests/lang.test.mjs` fails when a sentence has no English or is written outside `tr`. The services always answer in French:
pages show it through `KinoI18n.heard` (one sentence) or `heardIn` (an answer), with the English in
`gestion/i18n/en-services.js`; `gestion/tests/services-lang.test.mjs` fails when one is missing. Never compare or store a
translated text: use its key. The demo's own films, and what comes from the server, are not translated.

## What is not there yet

The audit against Kino v1 and the order of the work: [PLAN.md](PLAN.md).
