<p align="center"><img src="web/icons/icon-192.png" alt="Kino" width="120"></p>

# Kino v2

**A home cinema for film lovers.** Your own films and series on every screen of the house, in an interface made of glass and light, built on the official [Jellyfin](https://jellyfin.org) server.

🇫🇷 [Guide complet d'installation, pas à pas](README.md)

> **Status:** in development. The interface follows your device’s language (English or French); choose one yourself in My preferences › Language. The detailed guide is in French only for now.

## Install

You need Docker. If Kino v1 already runs on the same machine, do not use this: see [docs/INSTALLATION.md](docs/INSTALLATION.md) (French) to try v2 beside it.

1. Download this repository and open its `installation` folder.
2. Copy `.env.example` to `.env`. Nothing to edit.
3. Run `docker compose up -d`.
4. Open http://localhost:8080 and follow the first setup, then **Choose my films**: pick their folders on any disk. More can be added later in Administration › Libraries.

Optional parts are turned on in Kino, under Administration › Options: requests and downloads (with the VPN), access from outside the home, NVIDIA graphics cards, the graphics chip of Intel processors (NAS, Linux). Only the ports, the time zone and the server release are still changed in `.env`. The Android / Android TV app is built with [android-tv/build.sh](android-tv/README.md).

To see the interface without installing anything, open `web/index.html` in a browser: it is a demo with made-up films.

## For developers

No framework, no build step, no dependency. [Design](docs/DESIGN.md) · [Architecture](docs/ARCHITECTURE.md) · [Service contracts](docs/contrats/)

```sh
node --test "tests/**/*.test.mjs" "gestion/tests/**/*.test.mjs" "services/**/*.test.mjs"
```

## License

[GNU General Public License v2.0](LICENSE), like Jellyfin. Kino is not affiliated with the Jellyfin project.
