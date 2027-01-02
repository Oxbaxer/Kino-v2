# Kino v2 on your computer: the laboratory

🇫🇷 [En français](README.md)

[Kino v2 with Jellyfin](http://127.0.0.1:18765/) and the [demonstration](http://127.0.0.1:18765/index.html#/) use the same interface and the same player. The first address loads the library of the signed-in Jellyfin account. The second uses made-up films. The laboratory is independent of your usual server.

## First try

1. Open [the laboratory's administration](http://127.0.0.1:18765/#/serveur) on the host PC. Once signed in, the shield opens the overview. Choose “All sections” to reach every tool.
2. Choose “Start” and create a test account with a separate password. Do not enter any key from your usual installation.
3. Choose Films for /media/Films and Series for /media/Series. Leave the other folders on “Don't add”.
4. Once installation is over, go back to Kino v2 with the link at the top of the page. Play Kino Lab and the first episode of Kino Essais. The two silent test cards last about 30 seconds.
5. Open Users, create a test account limited to Films, then check in a private window that this account sees neither the series nor the administration.

## Scope

The laboratory's library, users and settings are its own, in its own volumes. To switch accounts, open your avatar and choose to change profile or sign out. Only public profiles appear before signing in; a hidden profile can type its name.

To try an invitation, open your avatar then “Invite someone”. Choose the rights and open the link in a private window on the same computer. Never share a real test link or a capture showing its code. Without Internet access, the Wishes catalogue and the critics' ratings stay empty in the laboratory.

To try it on a phone or a TV, open the laboratory to the home network, with this PC's address instead of `192.168.x.x`:

```powershell
$env:KINO_LAB_LAN='192.168.x.x'; docker compose --env-file empty.env -p kino-v2-lab -f compose.yaml -f compose.lan.yaml up -d --no-deps web
```

To close it again:

```powershell
docker compose --env-file empty.env -p kino-v2-lab -f compose.yaml up -d --no-deps web
```

Without this, only local port 18765 is published. Internal services cannot reach the Internet: extension catalogues, outside ratings, online searches and real downloads are therefore unavailable. Radarr, Sonarr, Prowlarr and qBittorrent are not connected, and the update and program pages have no access to Docker. These limits may raise warnings in Server status.

## PowerShell commands

From the Kino-v2/docker folder, with Docker Desktop and Node installed.

```powershell
node check.mjs
docker compose --env-file empty.env -p kino-v2-lab -f compose.yaml up -d --wait
node samples.mjs
node check.mjs --live
```

To test chapters, subtitles, resuming and successive episodes, use `node samples.mjs --extended` after the first two test cards, then scan the libraries in the laboratory. Kino Projection lasts four minutes, with three chapters and an external subtitle track. Kino Entracte lasts twelve minutes, for resuming. Kino Essais then has two episodes.

The live check creates no account. Existing video files are kept. To stop the laboratory and keep all its data:

```powershell
docker compose --env-file empty.env -p kino-v2-lab -f compose.yaml stop
```
