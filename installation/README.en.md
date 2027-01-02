# Complete installation of Kino v2

🇫🇷 [En français](README.md)

The server, the interface and the services, with nothing but this repository and Docker. This page is the short version, for Windows, Linux or a NAS; the detailed step-by-step guide is in the [README](../README.en.md), and the inner workings in the [technical guide](../docs/TECHNICAL.md).

**Warning**: on a computer where Kino v1 already runs, do not use this folder. The names and addresses are the same and Docker will refuse to start. To try v2 beside v1, follow [docs/INSTALLATION.en.md](../docs/INSTALLATION.en.md).

1. Copy `.env.example` under the name `.env`. Nothing to write in it.
2. In this folder:

```powershell
docker compose up -d
```

3. Open `http://localhost:8080`: Kino guides you to create your account, then choose your film folders (more can be added later in Administration › Libraries). From another device, replace `localhost` with the computer's address.

Optional, in Kino, **Administration › Options**: requests and downloads (with the VPN), access from outside the home, an NVIDIA graphics card or the chip of an Intel processor (NAS, Linux). Kino writes the settings in `.env` itself. Only the ports, the time zone and the server's version are still changed by hand in that file.

The Android and TV app is [downloaded here](https://github.com/Oxbaxer/Kino-v2/releases/latest/download/kino-android.apk). After an update with the button, Kino also offers it itself.

To update: Administration › Update › **Update now**. By hand, with a Git clone:

```powershell
git pull; docker compose pull; docker compose up -d; docker compose restart
```

On a NAS or Linux, files written by downloads belong to user `1000`. If yours is different (`id -u` and `id -g` tell you), add `KINO_PUID` and `KINO_PGID` to `.env`.
