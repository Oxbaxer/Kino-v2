# Kino technical guide

🇫🇷 [En français](TECHNIQUE.md) · New to this? Use the [step-by-step guide](../README.en.md) instead.

For people who already know Docker, and for developers: install Kino quickly, understand how it is built, run it safely, extend it.

- [1. Quick installation](#1-quick-installation)
- [2. Overview](#2-overview)
- [3. Containers, ports and volumes](#3-containers-ports-and-volumes)
- [4. Settings](#4-settings)
- [5. The services](#5-the-services)
- [6. The interface](#6-the-interface)
- [7. Security](#7-security)
- [8. Playback](#8-playback)
- [9. Requests and downloads](#9-requests-and-downloads)
- [10. Updates and releases](#10-updates-and-releases)
- [11. Access from outside](#11-access-from-outside)
- [12. Development](#12-development)
- [13. Why it is built this way](#13-why-it-is-built-this-way)

## 1. Quick installation

A recent Docker with Compose v2, on Linux, a NAS, Windows or macOS.

```sh
git clone https://github.com/Oxbaxer/Kino-v2.git && cd Kino-v2/installation
cp .env.example .env
docker compose up -d
```

Open `http://<address>:8080` and create the administrator account. Films are added from the interface (Administration › Libraries › Add a folder
from this computer): each folder becomes one more read-only mount, written by Kino in a generated Compose file.

If Kino v1 runs on the same machine, the container names and ports collide: see [INSTALLATION.en.md](INSTALLATION.en.md).

## 2. Overview

1. **The server**: the official Jellyfin image, pinned and never modified. It holds the library, the accounts, playback and conversion. Every
   Jellyfin app keeps working with it.
2. **The interface** (`web/`, `gestion/`): plain HTML, CSS and JavaScript, served by nginx straight from this folder.
3. **Small services** (`services/`): Node.js 24 programs without a single dependency, for what the server does not do.

```
        browser · installed web app · Android / TV app
                 │ :8080 (home)        https://<name>.duckdns.org (optional)
                 ▼                               │
   ┌──────── kino-web (nginx) ────────┐ ◀── kino-caddy (HTTPS)   kino-duckdns
   │ /              web/, gestion/    │
   │ /server/       kino:8096         │  Jellyfin: API, pictures, video
   │ /ratings/      ratings.json      │
   │ /keys-api/     kino-keys:8091    │
   │ /backup-api/   kino-backup:8092  │
   │ /cleanup-api/  kino-cleanup:8093 │
   │ /update-api/   kino-updater:8094 │
   │ /requests-api/ kino-requests:8090│ (optional)
   │ /federation-api/ kino-federation:8095, /federation/v1 :8097, /federation/play/ and /federation-play/ (films) (optional)
   └──────────────────────────────────┘
   kino-requests ─▶ TMDb · Radarr · Sonarr ─▶ Prowlarr ─▶ qBittorrent ─ gluetun (VPN)
```

## 3. Containers, ports and volumes

Files in `installation/`, combined through `COMPOSE_FILE` in `.env` (Administration › Options writes it):

| File | Adds |
|---|---|
| `compose.yaml` | `kino`, `kino-web`, `kino-ratings`, `kino-keys`, `kino-backup`, `kino-cleanup`, `kino-updater` |
| `compose.downloads.yaml` | `kino-vpn`, `kino-qbittorrent`, `kino-prowlarr`, `kino-radarr`, `kino-sonarr`, `kino-requests` |
| `compose.remote.yaml` | `kino-caddy`, `kino-duckdns` |
| `compose.nvidia.yaml` | The NVIDIA card for the server |
| `compose.intel.yaml` | The Intel chip (Quick Sync) for the server; Linux and NAS only |
| `compose.federation.yaml` | `kino-federation` (turned on in Administration › Federation) |

| Port | Open to | What |
|---|---|---|
| 8080 | the network | The interface |
| 8096 | the network | The server, for Jellyfin apps; never open it on your router ([why](#7-security)) |
| 80, 443 | the Internet, if outside access is on | Caddy |
| 8085, 9696, 7878, 8989 | this machine only | qBittorrent, Prowlarr, Radarr, Sonarr |

Kino's own services publish no port: they are reached through `kino-web`.

| Data | Where |
|---|---|
| Accounts, library, what everyone has watched, settings | volume `kino-config` |
| Conversions under way, thumbnails | volume `kino-cache` (can be lost) |
| Diary, per-user lists | the server's display preferences, so in `kino-config` |
| Keys saved in Kino, invitations | volume `kino-keys` |
| Requests and their settings | volume `kino-requests` |
| This Kino's signature, federations and members; resume points and watched marks of other Kinos' titles (`watch.db`) | volume `kino-federation`; if lost, you have to join again |
| Titles and posters lent by other Kinos | `catalog.db` and `pictures` in the same volume; if erased, they come back by themselves |
| Ratings; backup schedule | volumes `kino-ratings`, `kino-backup` |
| This device's preferences | the browser's local storage |

Volumes carry the project's name as a prefix (`kino-v2-serveur_kino-config`). Films are mounted read-only, except Kino's main folder and the folders you
allow, for the download programs only.

## 4. Settings

Nearly everything is set in Kino. `installation/.env` keeps what Compose needs; [.env.example](../installation/.env.example) explains each line.

| Variable | Default | Role |
|---|---|---|
| `KINO_MEDIA` | `./media` | Main folder, where downloads are filed |
| `KINO_WEB_PORT`, `KINO_PORT` | `8080`, `8096` | Ports of the interface and the server; `127.0.0.1:8096` keeps the second one to this machine |
| `TZ` | `Europe/Paris` | Time zone |
| `KINO_SERVER_VERSION` | `12.4` | Jellyfin release. Kino is tested with this one |
| `KINO_PROJECT` | `kino-v2-serveur` | Project name, prefix of the volumes |
| `KINO_PUID`, `KINO_PGID` | `1000` | Owner of the files the download programs write |
| `KINO_CLEANUP_IDLE_MINUTES` | `120` | Age at which an abandoned conversion is erased |
| `KINO_FEDERATION_ADDRESS` | the DuckDNS address | This Kino's `https://…` address for the others, if you use your own proxy |
| `KINO_<PROGRAM>_VERSION` | see the Compose files | Pin one program to a release |

Keys (`OMDB_API_KEY`, `MDBLIST_API_KEY`, `TMDB_API_KEY`, `KINO_API_KEY`) may be in `.env`; one saved in Administration › Keys and services wins.

## 5. The services

One folder each: `server.mjs` (HTTP), pure tested modules, `*.test.mjs`. Answers are `{ "ok": true, "data": … }` or
`{ "ok": false, "error": "…" }`. The full list of routes is at the top of each `server.mjs` (`ratings` has none: it writes a file).

| Service | What it does |
|---|---|
| `ratings` | Collects IMDb and Rotten Tomatoes ratings within a daily budget ([contract](contrats/ratings-contract.md)) |
| `keys` | Saves and tests keys, creates invitations; holds the shared administrator check (`auth.mjs`) |
| `backup` | Automatic backups, copies on another disk, taking a copy back |
| `cleanup` | Erases abandoned conversions |
| `updater` | Updates, options, folders, changing disk: everything that needs Docker |
| `requests` | Catalogue, requests, sources, downloads, categories ([contract](contrats/requests-contract.md)) |
| `federation` | Links this Kino to others: identity, links, members, the door, other Kinos' catalogue in an SQLite database, playback (nginx carries the video and asks at each piece whether it is allowed, port 8098) ([protocol](FEDERATION-PROTOCOL.en.md)) |

## 6. The interface

- `web/` is the whole v2 interface. Opened as `web/index.html`, it is a demonstration with made-up films. Served by nginx at `/`, the same page is given a few more scripts
  (`installation/web.conf`) and shows the real library.
- `gestion/` holds the scripts shared by the pages, and Administration (`gestion/admin/`, one file per section, [contract](contrats/admin-contract.md)).
- No framework, no bundler, no build. Each script publishes one global (`KinoPlayer`, `KinoEpisodes`…). Edit a file, reload the page.
- Text is written in French and translated through a dictionary: `tr('…')` with `web/js/lang-en.js`, `t('…')` with `gestion/i18n/en-*.js`. A test fails when
  a translation is missing.
- The same pages serve mouse, touch and remote control. [DESIGN.md](DESIGN.md) gives the rules.

## 7. Security

- **Identity comes from the server.** Services receive the session in `X-Kino-Token` and ask Jellyfin whose it is. Administration routes require an
  administrator; unknown tokens are rate-limited.
- **Keys never reach the browser.** The interface only learns whether a key is set and works.
- **Invitations**: 192 random bits, one use, 7 days. The account created can never be an administrator.
- **Downloads go through the VPN only**: qBittorrent has no network of its own.
- **`kino-updater` holds the Docker socket**, which amounts to full control of the machine. It publishes no port, answers administrators only and runs fixed scripts;
  what the page sends is checked against strict patterns. To do without it, remove the service from `compose.yaml` and update by hand.
- **Federation, when it is on**, opens two addresses to other Kinos: `/federation/v1` for messages, all signed, and `/federation/play/` for pieces of films, with a ticket. Everything is refused by default, and goes through ports separate from administration. The container is read-only, without
  privileges, and has no access to Docker. Its limits are written in the [protocol](FEDERATION-PROTOCOL.en.md#9-what-this-does-not-protect).
- **Sign-in attempts** are limited by nginx (10 a minute per address).
- **What goes out**: TMDb, OMDb, MDBList, GitHub, DuckDNS, the image registries, and the search sites you add; and the Kinos of your federations; each only for its feature. Jellyfin also fetches posters and summaries.

**Videos are checked title by title.** Jellyfin alone gives a film, its sound and its subtitles to whoever knows its internal number (32 hexadecimal characters), even with no account. In Kino,
nginx first asks Jellyfin whether the session may see that title (`/_kino_title` in `web.conf`): if not, the request is refused. Library and age limits therefore apply to the video too.

What stays open:

- **Port 8096** leads straight to Jellyfin, without this check. It is for Jellyfin apps, at home. **Never open it on your router.** If you do not use those apps, close it to the network:
  in `.env`, write `KINO_PORT=127.0.0.1:8096`, then `docker compose up -d`.
- **Posters** and photos can be read without an account by whoever knows the title's number: Jellyfin is made that way.
- A playback already started in one piece goes on until its current connection ends, even if access is removed meanwhile. The next request is refused.

## 8. Playback

- The page describes what the device decodes; the server answers with the file as it is, or converts it (HLS).
- The Android / TV app plays nearly everything directly with ExoPlayer and passes sound untouched to the TV or amplifier when they accept it.
- Several files of one film in its folder are versions of a single title; the choice is kept per device.
- One converted film uses about 80 MB of temporary files and one hardware session; without a graphics chip, one 4K conversion can take the whole processor.
- Casting: Cast+ (to the Kino app on a TV), Google Cast and AirPlay. Watching together uses Jellyfin SyncPlay.

## 9. Requests and downloads

1. Someone asks for a title found through TMDb. An administrator approves it and picks a source, or lets Kino choose.
2. Radarr (films) or Sonarr (series) gets the title unmonitored first: nothing is downloaded before approval.
3. qBittorrent downloads through the VPN. The finished file is hard-linked into the library when possible, copied otherwise.
4. Sharing stops after the time you set. A film removed by hand is not downloaded again.

Programs are linked and set at each start of `kino-requests` (`link.mjs`).

## 10. Updates and releases

- **Update now** starts a short-lived container that fetches the new files (`git pull` in a clone without local changes, otherwise GitHub's archive), pulls the images and
  starts Kino again. `.env` and volumes are kept.
- **By hand**: `git pull && docker compose pull && docker compose up -d && docker compose restart`.
- Before a program changes, its image and its settings are kept aside (the last three): Administration › Programs can go back.
- A version is a change to `gestion/version.json` (`YYYY.MM.DD[.N]`). Pushed to `main`, it is tagged and published by `.github/workflows/release.yml`.

Back up before updating: Administration › Backup, and keep a copy on another disk.

## 11. Access from outside

`compose.remote.yaml` adds Caddy (Let's Encrypt certificate) and DuckDNS. Forward TCP 80 and 443 to the machine. Visitors coming this way are marked as
outside, so the outside speed limit applies.

To use your own reverse proxy instead, send it to port 8080, never to 8096, with WebSocket support and no buffering, and pass `X-Forwarded-For`. nginx trusts that header only from
`172.16.0.0/12` (`set_real_ip_from` in `web.conf`): adapt it if your proxy is elsewhere. HTTPS is required by browsers for casting, installing Kino as an app and keeping films offline.

## 12. Development

```sh
node --test "tests/**/*.test.mjs" "gestion/tests/**/*.test.mjs" "services/**/*.test.mjs"
node docker/check.mjs
```

Node 24, nothing to install. GitHub runs the tests on every push. [docker/README.en.md](../docker/README.en.md) describes the laboratory, a complete Kino isolated from your own,
and [docker/federation](../docker/federation/README.md) the federation trial. The Android app: [android-tv/README.md](../android-tv/README.md).

| Folder | Holds |
|---|---|
| `web/`, `gestion/` | The interface, the shared scripts, Administration |
| `services/` | The Node services |
| `installation/` | The Docker installation |
| `docker/` | The laboratory and the trials |
| `android-tv/` | The Android and TV app |
| `tests/`, `gestion/tests/`, `services/*/*.test.mjs` | The tests |

Contributions: a test with each change, interface text in French with its English, code and comments in English, [Conventional Commits](https://www.conventionalcommits.org).
**Golden rule:** a feature that makes life harder for a non-technical person does not go in.

## 13. Why it is built this way

- **Official Jellyfin, never modified.** Kino benefits from its updates and existing apps keep working.
- **No framework, no dependency, no build.** Anyone can read it, and a `git pull` updates it. Smoothness comes from what the browser animates, not from the language.
- **Small services beside the server.** Each can stop without stopping the films.
- **Rust, later.** One small program could replace the Node services to save memory on a NAS, one service at a time, with the same routes. The interface would gain nothing from it.
