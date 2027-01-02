# Install Kino v2 beside Kino v1

🇫🇷 [En français](INSTALLATION.md)

To try v2 with your films and accounts, without stopping v1. If you do not have Kino v1, follow the [full guide](../README.en.md) instead.

## What changes on the server

- One addition only: a small web server (`kino-v2-web-1`) that serves v2's pages at `http://<PC address>:8082`.
- Nothing is changed in Kino v1: neither its containers, nor its settings, nor its files. It stays at its usual address.
- The new container keeps no data and has neither keys nor access to Docker. For films, accounts and services, it asks Kino v1.

## What you should know

- **This is your real library.** What you do in v2 (resume, watched, diary, My list, requests) is found in v1, and the other way round.
- **Administration buttons act for real**, as in v1.
- Everyone signs in once at the new address with their usual account. Settings kept on the device (preferences, downloads) start from scratch.
- **At home only**: the Internet address still opens v1.
- Videos go through Kino v1, which does not check each title as the complete v2 installation does ([details](TECHNICAL.md#7-security)).
- If Kino v1 is stopped, v2 opens but no longer finds the server.
- v2 follows the `Kino-v2` folder: a change to its pages shows as soon as the page is reloaded.

## Install

1. In Kino v1, make a backup: Administration › Backup.
2. Download Kino v2 if you have not: on [its GitHub page](https://github.com/Oxbaxer/Kino-v2), green **`<> Code`** button › **Download ZIP**, then extract it into `C:\` and rename the folder `Kino-v2`.
3. In File Explorer, open `Kino-v2\docker\serveur`, click in the address bar, type `powershell` and press **Enter**. Kino v1 must be running. Then:

```powershell
docker compose --env-file ../empty.env up -d
```

4. Open `http://localhost:8082` on the PC, then the PC's address followed by `:8082` on other devices. In the Android app, type this address in “Change server”.

## Go back

In the same PowerShell window:

```powershell
docker compose --env-file ../empty.env down
```

The container disappears and v1 has not moved. The diary, list and resume points saved during the trial stay on the server.

## Later: in place of v1

Once you have adopted v2, stop v1 (`docker compose down` in its `docker` folder, without the `-v` option: its data stays), then follow the [full guide](../README.en.md). v2 then starts from a fresh installation: your films stay where they are, and you create the accounts again.
