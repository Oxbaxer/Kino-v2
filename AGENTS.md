# Kino v2: shared instructions and handover for AI agents

Three agents work here for the same owner: Claude Code (reads this file through `CLAUDE.md`), Antigravity (through
`GEMINI.md`) and Codex (reads it by itself). **Read it fully before any work, update it after every action.**

This repository (`Oxbaxer/Kino-v2`, **public** since 2026-12-22, at the owner's request) stands alone since 2026-12-22: pages, shared scripts, services, Android app,
Docker files and tests are all here. Nothing in it may read a file outside of it (`tests/autonome.test.mjs` checks that).
It was started from Kino v1 (`Oxbaxer/Kino`, public), which still runs the owner's home server and lives its own life: a
fix made in one is not in the other until someone carries it over. The history before 2026-12-22 is in v1's `AGENTS.md`.

**Golden rule:** usable and intuitive for the greatest number.

## The owner

Not a developer; a cinephile. Always answer in French, with « tu », plainly. Interface text: French, « tu ». README and
guides: French, « vous ». Code, comments, commits and technical notes: English. End each turn with what was done, what was
verified, what was not, and at most one question.

## Rules that never bend

- No secret in Git. Never read, print or edit a real `.env` (`installation/.env.example` is fine; `docker/empty.env` is the
  file to give Compose for checks). Never ask for a password or key, never sign in for the owner.
- No real names, e-mail, personal domain or home address in files or commits. No third-party material (logos, posters).
- Commit only when the owner asks, then push. Never force-push or rewrite history. Conventional Commits, with why.
- The repository is public: anything pushed can be copied at once and for ever.
- Every change users should notice bumps `gestion/version.json` (`YYYY.MM.DD[.N]`, newest first, French notes in « tu »): pushing it
  tags and publishes a release (`.github/workflows/release.yml`), which Administration › Mise à jour offers.
- `README.md` is the step-by-step guide for people who know nothing about computers: keep it true to the screens.
- The owner's real server (Docker project `kino`, Kino v1): restarting a container is allowed; ask before creating or
  recreating one and before changing any setting. Never start `installation/` on that computer without the owner's yes.
- One look: the glass interface of `web/`. Never a second shell, never v1's pages or CSS.
- Test in a separate browser tab, at desktop and phone width; never use the owner's laboratory tab.
- Tests first; no dependency, no build step; small files; errors in plain French.
- Never two agents on the same files. Uncommitted changes you did not make: leave them and ask.

## Map

| Folder | What |
|---|---|
| `web/` | The interface. `index.html` alone is the demo; `js/live*.js` connect it to a server |
| `gestion/` | Scripts shared by the pages and the administration (server, playback, requests, `admin/` sections, English in `i18n/`), served at `/gestion/`; `version.json` |
| `services/` | The small Node 24 services: keys, requests, ratings, backup, cleanup, updater |
| `android-tv/` | The Android and Android TV app; `build.sh` puts the APK in `gestion/tv/` (not in Git) |
| `installation/` | The complete installation (server, pages, services; optional downloads, remote access, NVIDIA) |
| `docker/` | The laboratory (127.0.0.1:18765) and `serveur/`: v2's pages beside a running Kino v1 |
| `docs/` | `PLAN.md` (what is left), `DESIGN.md`, `ARCHITECTURE.md`, `INSTALLATION.md`, `contrats/` (services' APIs) |

The page's connected scripts are added by nginx: `docker/lab.conf`, `docker/serveur/web.conf` and `installation/web.conf`
hold the same five replacements (a test compares them).

Checks: `node --test "tests/**/*.test.mjs" "gestion/tests/**/*.test.mjs" "services/**/*.test.mjs"` (375) and
`node docker/check.mjs --live`. GitHub runs the tests on every push.

## In progress

- (nothing)

## State and open items

- Lots 1 to 4 of `docs/PLAN.md` are done. Lot 5 (English) waits for the texts to settle. Lot 6: installing beside v1 is
  prepared, not done; the owner makes a backup first, then decides.
- `installation/` was tried from a clean copy up to the welcome page: not a whole setup, nor downloads, remote access,
  NVIDIA and the updater.
- A real one-click update of Kino v2 has not been tried yet.
- The glass tiles sometimes show a bright stripe (owner: later).
- Not verified: Safari, Firefox, a physical Chromecast, two real viewers together.

## Log

Newest first: What / Why / Verified / State / Next.

### 2026-12-22 · Claude · Public repository, detailed installation guide
- What: `README.md` is now v1's step-by-step guide rewritten for v2 (folders, screens, options, troubleshooting), `README.en.md`, release
  workflow, version 2026.12.22.1. Messages of the administration name the `installation` folder.
- Why: the owner: « Passe le repo en public et fait en sorte de détailler l'ensemble de l'installation comme dans la V1 ».
- Verified: whole history searched for keys, names and addresses before publishing (none); links and commands of the guide checked;
  tests. NOT verified: the guide followed by someone from start to finish on a new computer.
- State: committed, pushed, public.
- Next: the owner reads the guide.

### 2026-12-22 · Claude · The repository stands alone
- What: brought in the shared scripts, the services, the Android app and their tests, a complete installation of its own
  (project `kino-v2-serveur`, so it cannot take over v1's data), tests on GitHub, this handover. The laboratory no longer reads `../Kino`.
- Why: the owner: « Il faut que tu fasses en sorte que Kino v2 soit un stand alone sur Git (toujours en privé) ».
- Verified: from a clean copy with no Kino next to it: 375 tests, and `installation/` started on other ports (pages, 142 addresses,
  services, welcome page), then removed. Laboratory recreated on the new folders, its data kept; `check.mjs --live` passes.
- State: committed and pushed.
- Next: the owner decides on installing v2 beside v1.
