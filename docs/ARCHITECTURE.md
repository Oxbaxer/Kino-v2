# Kino v2 architecture proposal

Kino v1 works: the upstream Jellyfin server, a client in plain JavaScript, eight small Node services, Docker Compose and an
Android / TV app around a WebView with a native player. v2 keeps what works and changes only where it pays.

## What makes an interface smooth

Animation cost on a page is the browser's work (style, layout, paint, compositing), not the speed of the language that
asked for it. Kino v1 measured it: the stuttering 3D shelves cost 50 to 100 ms a frame in compositing, with almost no
JavaScript (fixed in v2026.12.12). So:

- **The interface stays HTML, CSS and plain JavaScript**, with no framework and no build. Fluidity comes from animating
  only `transform` and `opacity`, few glass surfaces, View Transitions, scroll-driven animations and CSS springs
  (`linear()`), all run by the browser's compositor.
- **A Rust / WebAssembly interface (Leptos, Dioxus, Yew) would not be smoother.** It still drives the same DOM through
  JavaScript glue, adds a multi-megabyte download and a build step, and starts slower on a TV box.

## Where Rust pays

| Option | Gain | Cost | Verdict |
|---|---|---|---|
| **`kino-core`: one Rust binary (axum + tokio) replacing the Node services** (requests, keys, backup, cleanup, ratings, updater) | One process instead of eight containers; ~10-20 MB of memory instead of ~40-80 MB each; one typed model shared by every route; easy builds for an ARM NAS | Rewriting ~8 services and their tests | **Yes, step by step.** Same routes and same answers (`{ ok, data }`), so the client does not change. One service at a time, the Node one kept until its Rust twin passes the same tests |
| **Desktop app with Tauri 2** (Windows, macOS, Linux) | A small installer; a Rust core; a native player (libmpv) that plays every Blu-ray format without converting | The system WebView draws the interface, same as today | **Later**, after `kino-core` |
| **Rust in the Android / TV app** | None worth it: the native player (ExoPlayer), Cast and picture-in-picture are Java and work | A rewrite for nothing | **No.** Keep the Java wrapper |
| **A native Rust GPU interface** (Slint, Iced, Makepad) for TV | The only way out of the WebView | No mature Android TV support (remote focus, accessibility, video surfaces); the whole interface rewritten twice | **Not now.** Only if the WebView proves too slow on target TVs after the work above |
| **Small WebAssembly modules for heavy pure work** (search index, subtitle parsing, image decoding) | Real speed for those tasks | A small build step for that module only | **When a need shows up** |

## Proposed layout of this repository

```
web/          the interface
gestion/      scripts shared by the pages and the administration
services/     the Node services
android-tv/   the Android and TV app
installation/ the complete Docker installation
docker/       the laboratory, and v2 beside v1
core/       kino-core, the Rust services (to come)
desktop/    the Tauri app (later)
docs/       DESIGN.md, ARCHITECTURE.md
```

## Order of work

1. Approve the design direction with the mockup.
2. Bring the v1 client pages over to the new design, one page at a time, on real data.
3. Start `kino-core` with the smallest service (ratings), then the others, each behind the same routes.
4. Desktop app.
