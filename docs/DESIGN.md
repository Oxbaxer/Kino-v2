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

## Series

- The main button says where you are: « Reprendre · S2 É4 » or « Commencer · S1 É1 ».
- Episodes are wide 16:9 stills in one strip. Seen ones are dimmed with a check; the next one is ringed in the
  series' colour with « À suivre », and the strip opens on it. A started one shows « Il reste 11 min ».
- The season picker is the same glass lens as everywhere; changing season slides the strip in the direction of travel.
- In the player, the last 20 seconds show a glass card « Épisode suivant · Dans 7 s » with « Lire maintenant »; the
  picture dips to black and the next episode starts. Leaving saves where you are, and the page follows.

## Remote control

`web/js/focus.js` moves the focus to the nearest element in the direction pressed (closer along the axis, aligned across
it). Focus is a 3 px white ring plus the poster's spring lift, visible from a sofa. Back / Escape closes what is open.

## What the mockup does not show yet

Real data (it uses 20 demo titles and generated posters), the requests and catalogue pages, the administration, and the TV layout at 10 feet. These come next, once the direction is approved.
