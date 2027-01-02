<p align="center"><img src="web/icons/icon-192.png" alt="Kino" width="120"></p>

# Kino v2 — your cinema at home

🇫🇷 [En français](README.md) · 🔧 [Technical guide](docs/TECHNICAL.md), if you already know Docker · 📚 [All the documentation](docs/README.md)

**Kino turns your computer into a “personal Netflix” for your own films and series.**
You put your films in a folder; Kino recognises them, adds posters, summaries and actors, and you
can watch them on any screen in the house: the computer, a TV, a tablet, a phone.

This page explains **everything**, from the start, with no computer knowledge needed.
Read it in order and do the steps one after the other. Don't skip anything.

> [!IMPORTANT]
> **Is Kino v1 already installed on this computer?** Don't follow this guide: both use the same addresses and
> the same names. Follow [Install Kino v2 beside Kino v1](docs/INSTALLATION.en.md) instead.

⏱️ **Time needed:** about 45 minutes the first time (a good part of it waiting for downloads).

---

## Contents

1. [Before you start: words to know](#1-before-you-start-words-to-know)
2. [What you need](#2-what-you-need)
3. [Step 1 — Download Kino](#step-1--download-kino)
4. [Step 2 — Install Docker](#step-2--install-docker)
5. [Step 3 — Sort your films](#step-3--sort-your-films)
6. [Step 4 — Prepare Kino](#step-4--prepare-kino)
7. [Step 5 — Start Kino](#step-5--start-kino)
8. [Step 6 — Create your account and add your films](#step-6--create-your-account-and-add-your-films)
9. [Step 7 — Watch your films](#step-7--watch-your-films)
10. [Discover Kino](#discover-kino) (finding your way, diary, films to take with you offline,
    choosing what Kino offers)
11. [Everyday life](#everyday-life) (turn on, turn off, add films, back up, update)
12. [Options](#options) (IMDb ratings, graphics card, film requests,
    [Android and Android TV app (APK)](#the-android-and-android-tv-app-apk),
    [access from outside](#access-from-outside-family-and-friends),
    [federation](#link-your-kino-to-others-federation))
13. [If something goes wrong](#if-something-goes-wrong)
14. [The Kino project](#the-kino-project)

---

## 1. Before you start: words to know

Don't worry: here are the only slightly technical words on this page, explained simply.

| Word | What it means |
|---|---|
| **Folder** | A “binder” on your computer that holds files (for example *Documents*, *Downloads*). |
| **File Explorer** | The Windows program that shows your folders. Open it with the **yellow folder** icon in the taskbar, at the bottom of the screen, or with the **Windows + E** keys. |
| **Path** | The “address” of a folder on the computer, for example `D:\Films`. `C:` or `D:` is the disk, then come the folder names, separated by `\`. |
| **Address bar** | In File Explorer, the long box at the top of the window that shows the path of the open folder. |
| **Browser** | The program you use to go on the Internet: Chrome, Edge, Firefox… |
| **Docker** | A free program that runs Kino on your computer. You install it once, then forget about it. |
| **PowerShell** | A window where you type commands (written orders) instead of clicking. You will only have to **copy and paste** the commands on this page. |
| **Command** | A line of text to paste into PowerShell, then confirm with the **Enter** key. On this page, commands are in grey boxes. |
| **The `.env` file** | Kino's settings file. It is a simple text file, edited with Notepad. |
| **`localhost`** | Means “this very computer”. The address `http://localhost:8080` opens Kino on the computer where it is installed. |
| **Server** | The computer where Kino is installed and where your films are. The other screens in the house connect to it. |

### How to copy and paste a command

1. Move the mouse over a grey box on this page: a small **📋 (copy)** button appears on the right.
   Click it. (Or select the text with the mouse and press **Ctrl + C**.)
2. Click in the PowerShell window, then press **Ctrl + V** (or **right-click**) to paste.
3. Press the **Enter** key to confirm.

---

## 2. What you need

- ✅ A **computer running Windows 10 or Windows 11**. It will be the “server”.
  - It needs at least **8 GB of memory** (RAM). To check: Start menu › **Settings** ›
    **System** › **About**, line *Installed RAM*.
  - It must stay **on** whenever you want to watch a film (on it or on another screen).
- ✅ About **20 GB of free space** on the `C:` disk for the programs.
- ✅ **Your films and series**, on this computer or on a hard disk plugged into it.
- ✅ An **Internet connection** (to install, and for posters and summaries).
- ✅ Your **Windows password** (Windows may ask for it while installing Docker).

> [!NOTE]
> Do you have a NAS (Synology, QNAP…) rather than a PC? The steps are the same, but Docker is installed from
> the NAS's package centre. See [installation/README.en.md](installation/README.en.md).

---

## Step 1 — Download Kino

**Why:** to get Kino's files onto your computer.

1. On this GitHub page, go back to the very top. Above the list of files, on the right, there is a
   **green** button marked **`<> Code`**. Click it.
2. A small menu opens. At the bottom, click **Download ZIP**.
3. A file named **`Kino-v2-main.zip`** is downloaded. It lands in your **Downloads** folder.
   *(A ZIP file is a “box” holding several compressed files. It has to be opened before use.)*
4. Open **File Explorer** (**Windows + E**), then click **Downloads** in the left
   column.
5. **Right-click** `Kino-v2-main.zip`, then click **Extract All…**
6. A window opens with a path in a box. Delete that path, type **`C:\`** instead, then click
   **Extract**.
7. In File Explorer, click **This PC** in the left column, then double-click the **C:** disk.
   You will find a folder named **`Kino-v2-main`**.
8. **Right-click** `Kino-v2-main` › **Rename** (on Windows 11, it is the icon that looks like an
   “I” in the menu), type **`Kino-v2`** and press **Enter**.

✅ **It worked if:** you have a folder **`C:\Kino-v2`** and, inside it, among others, a folder named **`installation`**.

---

## Step 2 — Install Docker

**Why:** Docker is the engine that runs Kino. It is free for personal use.

1. Open your browser at https://www.docker.com/products/docker-desktop/
2. Click the **Download Docker Desktop** button, then **Download for Windows – AMD64**.
   *(Choose “ARM64” only if your computer has a “Snapdragon” processor; if in doubt,
   it is AMD64.)*
3. Once the file is downloaded, open it (it is called `Docker Desktop Installer.exe`, in
   *Downloads*). If Windows asks “Do you want to allow this app to make changes to your device?”,
   answer **Yes**.
4. A *Configuration* window appears. **Leave the boxes as they are** (in particular
   **Use WSL 2 instead of Hyper-V**) and click **OK**. Installing takes a few minutes.
5. At the end, click **Close and restart**. **The computer restarts.**
6. After the restart, Docker Desktop opens by itself (if not: Start menu › type **Docker Desktop** ›
   click it).
   - It shows its terms of use: read them, then click **Accept**.
   - If it offers a choice of settings, keep the recommended ones (**Use recommended settings**) and click
     **Finish**.
   - If it asks you to create an account or sign in: this is **not needed**. Click
     **Skip** or **Continue without signing in**. If it asks a few questions, click **Skip** too.
   - If it shows a message about **WSL** (“WSL needs updating” or similar), click the button
     offered and let it work. A black window may open for a moment: this is normal.
7. To have Kino start by itself with the computer: in Docker Desktop, click the **cogwheel** ⚙️
   at the top right, then in **General**, tick **Start Docker Desktop when you sign in to your computer**, and
   click **Apply** (or **Apply & restart**).

✅ **It worked if:** at the bottom left of the Docker Desktop window, you see **Engine running**
on a **green** background.

> [!WARNING]
> If Docker shows **“Virtualization support not detected”**, an
> option has to be turned on in the computer's start-up settings (the “BIOS”). It is the only delicate step:
> ask someone who is comfortable with computers, or search the Internet for
> “enable virtualization” followed by the make of your computer.

You can close the Docker Desktop window: it keeps running in the background (small **whale**
🐳 near the clock, at the bottom right of the screen).

---

## Step 3 — Sort your films

**Why:** Kino needs films on one side and series on the other, in separate folders.

**Already the case?** Leave everything where it is, even on several disks, and go to step 4: you will show these
folders to Kino in step 6, by clicking on them. Otherwise:

1. Choose where your **library** (the folder that will hold everything) will be. For example on the `D:` disk if you have one (it is often where
   big files are kept), otherwise on `C:`.
2. In File Explorer, go to that disk, **right-click in an empty space** › **New** ›
   **Folder**, and name it **`Library`**.
3. Open this `Library` folder and create **two folders** in it: **`Film`** and **`serie`** (written exactly like this, in French). With these names, Kino recognises them
   by itself.
4. Move your films into `Film` and your series into `serie`, like this:

```
D:\Library
├── Film
│   ├── Le Samouraï (1967).mkv
│   └── Children of Paradise (1945)
│       └── Children of Paradise (1945).mkv
└── serie
    └── Kaamelott
        ├── Season 01
        │   ├── Kaamelott S01E01.mkv
        │   └── Kaamelott S01E02.mkv
        └── Season 02
            └── ...
```

> [!TIP]
> - **Films:** the title followed by the **year in brackets** helps Kino find the right film (there are
>   often several films with the same name).
> - **Series:** one folder per series, one folder per season (`Season 01`, `Season 02`…), and in the name of
>   each episode, its code: `S01E02` means *season 1, episode 2*.
> - No need to be perfect: you can correct a badly recognised film later.

> [!TIP]
> **Several versions of the same film** (4K and 1080p, long version, director's cut…): put them
> **in the film's folder**, each named like the folder, followed by a **dash with spaces around it** and the name
> of the version:
>
> ```
> Film
> └── Blade Runner (1982)
>     ├── Blade Runner (1982) - 4K.mkv
>     ├── Blade Runner (1982) - Director's Cut.mkv
>     └── Blade Runner (1982) - Final Cut.mkv
> ```
>
> Kino then shows a single film, with a **Version** choice on its page (with the picture, sound and size of
> each one) just below the **Play** button. Your choice is remembered on each device.

✅ **It worked if:** your films and your series are in separate folders.

---

## Step 4 — Prepare Kino

**Why:** to create Kino's settings file. A single command, nothing to write in it.

### 4.1 Open PowerShell in the right place

1. In File Explorer, open the folder **`C:\Kino-v2\installation`** (C: disk › Kino-v2 › installation).
2. Click **once** in the **address bar** at the top of the window: the path `C:\Kino-v2\installation` is
   highlighted (blue).
3. Simply type **`powershell`** (the blue text is replaced), then press **Enter**.
4. A **blue or black** window opens, with a line ending in `C:\Kino-v2\installation>`. This is PowerShell,
   already in the right folder. **Keep this window open** for what follows.

### 4.2 Create the settings file

Copy this command, paste it into PowerShell and press **Enter**
(it makes a copy of the settings template, named `.env`):

```powershell
Copy-Item .env.example .env
```

Nothing is displayed: this is normal, it means all went well.

> [!CAUTION]
> The `.env` file stays **on your computer**. **Never** send it to anyone and never publish it
> anywhere: later on, it may hold personal keys (which are like passwords).

✅ **It worked if:** nothing appears in red, and a new `C:\Kino-v2\installation>` line is waiting for you.

---

## Step 5 — Start Kino

**Why:** to start Kino for the first time. Docker will download everything Kino needs.

1. Check that Docker Desktop is running (the whale 🐳 near the clock, or **Engine running** in its
   window).
2. In PowerShell (the window ending in `C:\Kino-v2\installation>`), copy and paste this command and press
   **Enter**:

   ```powershell
   docker compose up -d
   ```

3. **Be patient.** The first time, Docker downloads about 1 GB: this can take 2 to 15 minutes depending on
   your connection. Lines scroll by, with progress bars: this is normal.
4. It is finished when PowerShell shows a line ending in `C:\Kino-v2\installation>` again and the
   last lines say **Started** or **Running**.

✅ **It worked if:** in Docker Desktop, under **Containers** (on the left), you see **kino-v2-serveur** with
**green** dots.

> [!NOTE]
> If PowerShell answers that **“docker” is not recognized**, Docker Desktop is not running yet or the computer
> was not restarted after installing it. Start Docker Desktop, wait for **Engine running**, close PowerShell,
> open it again (step 4.1) and start over.

---

## Step 6 — Create your account and add your films

**Why:** the first time, Kino asks you to create the main account (the “administrator”) and to show it
where your films are. This is done **only once**.

> [!IMPORTANT]
> Do this step **in full, in one go**. Don't turn off the computer or close Docker before
> seeing the **“All set!”** screen.

1. Open your browser and type in the address bar (at the very top): **`http://localhost:8080`**,
   then **Enter**. The **“Welcome to Kino”** screen appears (if “Kino is starting”
   shows first, wait: the page goes on by itself). Click **Start**.
2. **Your account:** choose a **name** (your first name, for example) and a **password** (at least 4 characters,
   typed twice). **Write them down**: this is the main account, which can set everything. Click **Continue**.
3. **Where are your films?** Kino will ask for them right after. Click **Continue**.
4. **Setting up:** Kino sets everything in your language and creates your account. If a step fails, click
   **Try again**: what is already done is not done again.
5. **All set!** You are signed in. Click **Choose my films**, then **Choose a folder**.
6. A window shows the computer's disks. Open the right disk, then the folder where your films are (for example
   `D:` › `Library`), and click **Choose this folder**.
7. Say what it holds: **Films** or **Series**. If it holds a `Film` folder and a `serie` folder, Kino has already
   recognised them. The **Category** (Anime, Documentaries, Cartoons, or your own with **Other…**) gives these titles their own
   filter in the Films and Series pages; leave **Ordinary** for the others (the
   **Change the category** button lets you come back to it later). Click **Add to Kino**: it restarts (about a minute) and files your titles.
8. Another disk or another folder? Do it again with **Choose a folder**. Otherwise, click **Home**, at the top.

> [!NOTE]
> - Kino only **reads** these folders: it can neither change nor delete your files.
> - Windows folders, hidden folders and the whole `C:` disk cannot be chosen: this is on purpose.
> - Folders on another computer or a NAS (network drives) do not appear in this window.

Kino then starts going through your films **in the background**: it looks for posters, summaries, actors… This
takes from a few minutes to an hour for a big collection. You can already go to the next step.

✅ **It worked if:** your folder appears under **Folders Kino can see**, and your films gradually arrive on the home page.

---

## Step 7 — Watch your films

### On the computer where Kino is installed

1. Open your browser at **`http://localhost:8080`**
2. Sign in with the **user name** and **password** from step 6.
3. 🎬 Welcome to Kino! Your films appear as they are recognised.

> [!TIP]
> Add this page to your **favourites** (the ☆ star in the address bar) to find it easily.

### On another screen in the house (TV, tablet, phone, other computer)

The other screens must be connected to **the same Internet box** (the same Wi-Fi) as Kino's computer.

1. **Find the address of Kino's computer on your network.** In PowerShell, type:

   ```powershell
   ipconfig
   ```

   Look for the **IPv4 Address** line: it is a series of 4 numbers, for example **`192.168.1.20`**.
   *(If there are several blocks, take the one named “Wi-Fi” or “Ethernet”.)*
2. On the other screen, open the browser and type: **`http://192.168.1.20:8080`**, replacing
   `192.168.1.20` with **your** address, and not forgetting **`:8080`** at the end.
3. Sign in. Add the page to the favourites.
4. The first time, Kino's computer may show a **Windows firewall** window asking whether to
   allow Docker on **private networks**: click **Allow**.

### Give each member of the family an account

Everyone can have their own account, with the films they have watched, their list and their settings.
In Kino: **Administration** › **Users** › **Add a user**.

> [!NOTE]
> **Where is Administration?** It is the **shield**, at the top right, shown only to administrators.
> Click it, then **All sections** to choose the page. Everywhere in this guide,
> “**Administration** › **Users**” means: the shield, **All sections**, then **Users**.

Even simpler: **Administration** › **Users** › **Invite someone**. Choose what the person
may do, then send them the link in a message: they choose their own name and password. A link
works only once, for 7 days.

---

## Discover Kino

### Finding your way

- **At the top, in the middle:** **Home**, **Films**, **Series**, **My list** and **Wishes**.
- **At the top, on the right:** the **magnifying glass** (search, also with **Ctrl + K**), the **bell** (what is new), the
  **sun** (the look: more or less transparent glass, animations, large text, contrast, **TV** mode), the
  **shield** (administrators only) and your **avatar** (change profile, preferences, sign out).
- **My preferences** (through the avatar): the sound's language, subtitles and how they look, the order of the rows on the home page.
- **In the player:** **N** and **P** for the next or previous episode, **C** for subtitles, **G** and **H**
  to move them earlier or later, **I** to **shrink** the film to a corner and go on browsing Kino.
- **On a film's page:** the version to play, the ratings, the cast, the
  map of links with the rest of your collection, and **Watch together** to see the film with others, each
  at home.

**Language:** Kino follows the device's language, English or French. To choose one yourself:
**My preferences** › **Language**. Each device keeps its choice. The films' summaries and genres come from the
server and keep its language.

### The viewing diary

The **Diary** (in **My list**) keeps the films you have seen, month by month, with your figures for the year.

- **By itself:** a film watched to the end is added to the diary.
- **By hand:** for a film seen elsewhere, open its page and press **Watched**. In the diary, you can
  then give it stars, write a few words and change the date or the place.

Each member of the family has their own diary, kept on the server: they find it on all their screens.

### Take films with you offline (train, plane)

On a phone, a tablet or a laptop, you can **keep a film** to watch it where there
is no Internet.

1. On a film's page, press the **down arrow**. For a series, you can take one episode or
   the whole season.
2. Choose the **quality** (with its size), the language and the subtitles, then start.
3. **In the Android app**, the phone takes care of it by itself, even with the screen off. **In a browser**,
   keep Kino open until the end.
4. Your kept films are in **My list** › **Downloaded**. With no connection, Kino opens anyway and offers them.

> [!IMPORTANT]
> Browsers keep films **only with Kino's secure address** (`https://…`, see
> [Access from outside](#access-from-outside-family-and-friends)). With the home address
> (`http://192.168…:8080`), it is not possible. The Android app always manages it; but to open
> Kino **with no connection at all**, set the app to the `https://…` address too.

### Choose what Kino offers (for the owner)

Too many things? In **Administration** › **Features**, each feature has its own
switch: Tonight, Sagas, Map of links, Diary, Wishes and requests, Critics’ ratings,
Downloads, Watch together, Cast to the TV, Screensaver. A few more settings:

- **Diary**: add films watched to the end by itself, or not;
- **Downloads**: the highest quality allowed (a lower quality takes less room and gives Kino's computer
  less work).

What you turn off disappears for everyone, from menus and pages alike; **nothing is erased**, everything comes back
when you turn it on again. For one person only, **Administration** › **Users** › their account ›
**Permissions**: untick **Download** or set **Watch together**.

---

## Everyday life

### Turning on and off

- **Nothing to do:** if you ticked automatic start in step 2, Kino starts by itself with
  the computer (wait a minute after turning it on).
- **Stop Kino** (rarely useful): open PowerShell in `C:\Kino-v2\installation` (step 4.1) and type
  `docker compose down`. To start it again: `docker compose up -d`. **Nothing is lost**: your accounts and
  settings are kept.

### Add films

Simply drop the new files into your film or series folders. Kino finds them by itself. To go faster:
**Administration** › **Libraries** › **Scan all libraries**.

### Add a folder or a disk

**Administration** › **Libraries** › **Add a folder from this computer** › **Choose a folder**. Its films join
the ones you already have. Kino restarts to see it: do it when nobody is watching a film. In the same place,
**Remove** takes a folder out of Kino, without touching your files.

### Change disk

A new, bigger hard disk? Kino puts everything there itself: **Administration** › **Libraries** › **Change disk**.

1. Next to **Kino’s main folder** (or one of your folders, or the **Downloads**), click **Change disk**.
2. Open the new disk (`D:` for example), then choose it. Kino creates a folder of the same name there: nothing else is touched.
3. Click **Copy**. Allow several hours for a large collection. You can close the page and watch your films
   meanwhile. Leave the computer on; if it turns off, come back to the page and click **Resume**.
4. At the end, Kino checks, restarts and uses the new disk. Your libraries and what everyone has watched do not change.
5. Play a film or two, then click **Erase the old copy** to free the old disk. Until you do,
   your original files stay there.

Each folder can also go to its own disk: films on one, series on the other. Click **Change disk** next to the
folder you want. If you already have a “Film” folder of your own on that disk, Kino leaves it alone and creates “Film (Kino)”.

An external disk was unplugged? Plug it back in, then restart Kino's computer so that it finds it again.

### Check that all is well

**Administration** › **Server status** checks everything at once: the server, the libraries, the room on
the disks, the tasks, the last backup, the keys, the ratings, the downloads (Radarr, Sonarr, VPN) and remote access.
Each line says **OK**, **Needs a look** or **Problem**, in one sentence, with a link to the page that fixes it.
Nothing is changed from this page: it is the first place to look when something does not work.

No need to think about it: Kino does these checks every 30 minutes while an administrator is using it.
When it finds **something new**, a small dot lights up on the **Administration** button (the
shield, at the top right): **orange** for something to look at, **red** for a problem. It goes out as soon as
you open **Server status**, and only comes back if something new appears.

**Disk space takes care of itself.** When a film has to be converted while it is being watched, Kino
writes temporary files. It erases them as soon as you stop and, if a device went to sleep without
warning, **2 hours later** at most. Even with many accounts, these files do not pile up.

### Make a backup

**Administration** › **Backup** › **Back up now** copies your accounts, your settings, what everyone has
watched and the diary (about a minute). Your films are not copied: they stay where they are. Make one
**before each update**, and from time to time: **Server status** reminds you when there is none
or when the last one is more than a month old.

If something goes wrong, choose a backup in the list and click **Go back to this
backup**: the server restarts (a few minutes) and returns to that state. Everything that changed since is
lost, for everyone.

**Without thinking about it:** on the same page, the **Automatic backup** card makes a backup by itself, at
night, **every night**, **every week** or **every month**, and keeps only the most recent ones (for example the
last 4). It is on from the start, once a week; if your Kino is older, turn on
**Back up automatically**, choose, then **Save**. If the computer was off on the planned night, the backup is made
shortly after it is turned on. Backups you make yourself are never erased. If an automatic
backup fails, **Server status** tells you.

**A copy on another disk:** backups are on the same disk as Kino, and would disappear with it. On the
same page, in **Keep a copy elsewhere**, click **Choose a folder** and pick one on another disk
(an external disk, for example). Kino creates the “Kino-Sauvegardes” folder there and copies each backup to it by itself. If
the disk is no longer plugged in, **Server status** tells you.

**Put everything back in a brand-new Kino:** choose the same folder on the new Kino's **Backup** page. Your old
backups appear: click **Take back**, then **Go back to this backup**.

### Move Kino to another device (a NAS, a new PC)

Your accounts, your settings, your libraries, what everyone has watched and the favourites follow you. Your films are copied
separately, like any other files.

1. **On the old Kino:** **Administration** › **Backup**, choose a folder in **Keep a copy elsewhere**, then
   **Back up now**. Then copy the “Kino-Sauvegardes” folder and your films to the new device. They may
   be laid out differently from before; inside each film folder, keep the same subfolders.
2. **On the new device:** install Kino as you did the first time, with a temporary account and without adding a folder.
3. In **Administration** › **Backup**, choose the folder **that contains** “Kino-Sauvegardes”, click
   **Take back**, then **Go back to this backup**. Reload, and sign in with your account **from before**.
4. Kino checks everything and repairs what depended on the old device. Click **Find my folders**: for each one,
   Kino recalls a few titles it held, and you show it where it is now.

Requests, downloads, access from outside and your keys (TMDb, OMDb) are not in the backup:
turn them on again in **Options** and **Keys and services**. Erase the old Kino only once the new one is checked.

> [!TIP]
> The keys of the **Keys and services** page are not backed up: keep them on your side.

### Update Kino

**Before you start**, make a backup (above).

**Administration** › **Update** tells you whether a new version is out and what it brings. For
this, Kino reads the number of the latest version on GitHub, at most every six hours; nothing else is
sent.

**In one click**: on that same page, click **Update now**. Kino downloads the new
version, puts it in place of the old one and restarts (it is unavailable for a few minutes). Your accounts,
settings, keys and your `.env` file are kept. The page follows each step and reloads at the end.

> So that Kino can restart itself, the small `kino-updater` service has access to Docker. It only does what
> you ask for in Administration (updates, options, folders, changing disk), and only an administrator
> can use it.

**Versions**: each Kino version carries a dated number (for example `2026.12.22.1`). The page shows the one
installed on your server and the latest published; all are listed in the
[published versions](https://github.com/Oxbaxer/Kino-v2/releases), each with what it brings (in French) and its ZIP file.

**The programs installed with Kino** (qBittorrent, Prowlarr, Radarr, Sonarr, the VPN, Caddy…) move to their
latest version with each Kino update. If Kino has not changed for a long time, **Update the
programs** (same page) fetches them without touching Kino. The Kino server itself changes version
only with Kino.

**One program at a time**: **Administration › Programs** shows each one's version, says whether a more recent one
exists and its number (Kino checks every 12 hours, without downloading anything) and updates it alone.
Before each change, Kino keeps the previous version and its settings aside (the last 3): if a program
causes trouble after an update, **Go back to this one** puts it back as before.

**Going back**: if a new version causes you trouble, **Go back to a previous version** (same
page) installs an earlier published version, in the same way. **Update now** then brings you back to the
latest. Make a backup first.

**By hand** (only once if your Kino is older than the button, or if the button does not work):

1. Download the ZIP again from this page (step 1, points 1 to 3) and extract it into `C:\` (points 4 to 6).
2. Open the new folder `C:\Kino-v2-main`, select everything (**Ctrl + A**), copy (**Ctrl + C**), open
   `C:\Kino-v2` and paste (**Ctrl + V**). When Windows asks what to do, choose
   **Replace the files in the destination**.
   *(Your `.env` file is not touched: it is not in the ZIP.)*
3. Delete the `C:\Kino-v2-main` folder, no longer needed.
4. Open PowerShell in `C:\Kino-v2\installation` (step 4.1) and type these three commands, **one after the other**:

   ```powershell
   docker compose pull
   ```

   ```powershell
   docker compose up -d
   ```

   ```powershell
   docker compose restart kino-web
   ```

   *(The last one restarts only the interface, so that it takes its new settings: a few seconds.)*

Your accounts, your watched films and your settings are kept.

---

## Options

Everything below is **optional**. Kino works very well without it. Come back to it once the basic installation works.

### Keys, from Kino (“Keys and services” page)

Some options need a **key**: a long secret code that lets them talk to an online service.
No need to open a file: it is all set in Kino, in **Administration** › **Keys and services**.

- **Add**: paste the key, Kino tries it at once, then saves it. It is used **straight away**, without restarting
  anything, and is **never shown again** (it stays on your server).
- **Test**: checks at any time that a key still works.
- **The Kino server key** (needed for ratings and requests): simply click
  **Create automatically**.

*If you had already put your keys in the `.env` file, they still work: the page says so
(“In the .env file”). A key added in Kino wins over the one in `.env`.*

### IMDb and Rotten Tomatoes ratings

To show the ratings of the IMDb and Rotten Tomatoes sites on each film.

1. Go to https://www.omdbapi.com/apikey.aspx, choose **FREE**, fill in your e-mail and confirm.
   Open the e-mail you receive and click the activation link: the e-mail also holds your key.
2. In Kino, **Administration** › **Keys and services**: under **IMDb ratings (OMDb)**, click **Add** and
   paste the key. Under **Kino server key**, click **Create automatically**.
3. *Optional, for the Rotten Tomatoes score:* create an account at https://mdblist.com, then go to
   **Preferences** › **API**, create a key and add it under **Rotten Tomatoes (MDBList)**.

Ratings arrive little by little (about 900 titles a day). You can follow them in **Administration** › **Ratings**.

### An NVIDIA graphics card

If your computer has an **NVIDIA** graphics card (GeForce, RTX…), it makes playback much smoother when
a film has to be converted for the screen showing it (4K films, HDR…).

In Kino, **Administration** › **Options** › **Use the NVIDIA card**. Kino restarts (about a minute) and sets
conversion by itself. If the card cannot be used, it says so and puts everything back as before.

### The graphics chip of an Intel processor (NAS, small PC)

Many NAS devices and small PCs have no graphics card, but their **Intel** processor contains a chip that can
convert films. Without it, a 4K film to convert may stutter on this kind of device.

In Kino, **Administration** › **Options** › **Use the Intel chip**. Kino first tries it on a small video: if it
works, it restarts (about a minute) and sets conversion by itself; otherwise, it says so and changes nothing.

> - It cannot be used with Docker on **Windows** or **Mac**, only on a NAS or a computer running Linux.
> - Some NAS devices have an Intel chip but **do not let it be used**: check the exact model before buying.

### Skip the intro, on all your series

Kino offers “Skip intro” when the file marks its chapters. Many do not. In
**Administration** › **Options** › **Skip intros everywhere**, click **Find the intros**: your server
compares the sound of a season's episodes to find the intro. It restarts once, then the first
search can take several hours with a large collection. New episodes are then handled each night.

This adds a free extension to your server, [Intro Skipper](https://github.com/intro-skipper/intro-skipper). Everything
happens at your place, and **Turn off** removes it.

### Requests for films and series

With this option, you and your family and friends can **search for a film or a series that is not in your
library** and click **Request the download**. You (the administrator) receive the request, choose
a source and approve: the download happens **by itself**, then the title appears in Kino, filed in the right
place.

> [!WARNING]
> ⚖️ Download **only what you have the right to download**. You alone are responsible for it.

**You also need:**
- a **NordVPN** subscription (paid). A VPN sends your connection through a go-between: with Kino, **all**
  downloads go through it, and if the VPN is cut, nothing downloads any more;
- a **TMDb** account (free): it is the big film database used to search for titles;
- the **Kino server key** (see “Keys, from Kino” above).

#### a) Get the TMDb key

1. Create an account at https://www.themoviedb.org (**Join TMDB** button), then confirm your e-mail.
2. Once signed in, go to https://www.themoviedb.org/settings/api and click **Create**, then
   **Developer**. Accept the terms.
3. Fill in the form: type of use **Personal**, application name **Kino**, site address
   **`http://localhost`**, and a short summary (“My personal film server”). Confirm.
4. The page shows two codes. Copy the **API Key**, **the shorter** of the two.

#### b) Get your VPN's token (NordVPN)

1. Sign in at https://my.nordaccount.com, click **NordVPN**, then
   **Set up NordVPN manually**. NordVPN may e-mail you a code
   to confirm.
2. Click **Generate new token**, choose that it does not expire, and **copy the token**
   (a long code).

*Proton VPN, Mullvad and Surfshark work too: on their site, create a **WireGuard** configuration, and keep it
open. Kino will ask for its private key, and its address for Mullvad and Surfshark.*

#### c) Turn on downloads in Kino

In Kino, **Administration** › **Options** › **Turn on downloads**:

1. **Where to keep downloaded titles**: click **Choose a folder**. Take a new, empty folder (for example
   `D:\Kino`), or the one that already holds your `Film` and `serie` folders. Kino may write in it.
2. **Where to keep downloads, under way and shared**: leave it as it is, or choose another disk.
3. **Your VPN**: choose your VPN and a country, then paste the token (or the key).
4. **Searching for titles**: paste the **TMDb key**.
5. Click **Turn on** and keep the page open.

Kino downloads the programs (a few minutes the first time), **tries the VPN**, then sets and links everything **by itself**.
If the VPN does not connect, it says so and puts everything back as before. For your information:
- files first arrive in the downloads folder, then are filed automatically in `Film`, or in
  `serie\<name of the series>\Saison 01`… If you choose nothing, it is `Telechargements`, in the main folder: nothing takes
  double the room there. You can put it **on another disk** (**Administration** › **Options** › **Change the VPN or the
  folders**, or **Libraries** › **Change disk**): Kino copies what is under way to it, but a title then takes up twice its size while it is shared;
- a finished download stays shared with others for **2 days**, then it is stopped and cleaned up
  automatically. The film itself stays in your library. This time is set in **Administration** ›
  **Downloads** (from 1 day to no limit).

**Are your films on an ordinary hard disk?** Several downloads at once slow it down a lot. In **Administration** ›
**Downloads**, **Download to a fast disk first** puts files under way on an SSD, then Kino files them in their place once
finished. It always leaves at least 20 GB free there: a download that is too big goes straight to its usual place.

The same page then lets you **change VPN**, or **turn off** downloads (your films and settings stay).

#### d) Add search sites

Kino searches for films on sites that **you** choose.

1. In Kino, go to **Administration** › **Sources**.
2. In “Add a source”, type the site's name, then click **Add**.
3. Fill in what the site asks for (your key or your account on that site, if one is needed; a link leads to the
   site's page where you can find them), then **Add the source**. Kino tries the site before adding it.
   Do this again for each site.

That's all: Kino passes these sites on by itself. On the same page, you see whether each site works, and
you can try it, turn it off for a while or remove it.

*The few sites that ask you to copy a picture's text to sign in are added in the Prowlarr program:
on Kino's computer, open **`http://localhost:9696`**, then **Indexers** › **Add Indexer**.*

#### e) Use requests

- **Everyone:** open **Wishes**: the catalogue (platforms, trends, genres) and a search beyond
  your library. Open a title and click **Request**; for a series, you can choose the seasons.
  **My requests**, in the same place, shows where each request stands, and the **bell** tells you when the title
  is there. If something is missing, request it again. For a series you already have, its page offers
  **Request more episodes**.
- **The administrator:** a **number** appears on the shield when a request is waiting. Go to
  **Administration** › **Requests** and open the request: Kino offers the sources it found, **the best one
  first**, with the language and quality explained in plain words. Choose one and approve,
  or refuse with a short note for the person.
- **Downloads:** **Administration** › **Downloads** shows what is downloading (progress, speed,
  time left) and the finished films still being shared, one line each. Tick one or several lines to **Pause**,
  **Resume** or **Remove**, and click a line to see its details.
  **Remove** stops the download for good and erases what was already downloaded; nothing is started in
  its place, and the request goes back to “to approve” so that you can choose another source or refuse it.
- **Going slower:** on the same page, **Reduce the speed** asks for the download and upload speeds not to exceed,
  in MB or KB per second. Handy when someone is watching a film. The same button then goes back to normal speed.
- **In the wrong place?** On the page of a film or a series, an administrator can click **Change catalogue**: Kino moves
  the files to the right place.
- **Filing in your own folders:** open **Administration** › **Libraries** › **Add a folder from this computer**,
  then click **Allow** under “File downloads in your own folders”. When approving a request, **File in**
  then offers your folders, and Kino remembers your choice for the next ones. While a download is shared, it takes up
  twice its size.
- **Categories:** in **Administration** › **Categories**, you can create your own shelves, for example
  “Manga” for Japanese animation. Kino creates the folders and libraries itself, and files matching titles
  there.

### The Android and Android TV app (APK)

Kino has a **single Android app** for **Android phones and tablets** and for **Android TV / Google TV
sets** (Sony, Philips, TCL, Chromecast with Google TV, Nvidia Shield…). It adapts
by itself to the screen (touch on a phone or tablet, full screen with the remote on a TV) and
includes:

- **The native ExoPlayer player** dressed in Kino's cinema style: smooth hardware playback of MKV, 4K and HDR files,
  native sound, chapter navigation, custom subtitles (style, size, position) and 24p matching on
  TV.
- **Casting to the TV (from a phone)**: **Cast+** (sent straight to the Kino TV app in original
  4K/HDR/MKV quality, with a remote control) and **classic Cast** (Chromecast on the Wi-Fi network).
- **One-click update inside the app**: as soon as a new version of the APK is ready on your server,
  the app offers an **Update** button (also in **My preferences**, **Kino app** card).

It is not on the Play Store: you download it from GitHub, then install it. It is the same file for the phone
and for the TV.

**1. The app's address:**

**`https://github.com/Oxbaxer/Kino-v2/releases/latest/download/kino-android.apk`**

*(After a click on **Administration** › **Update** › **Update now**, your Kino offers it too, in **My
preferences** and at `http://192.168.1.20:8080/tv/kino-tv.apk`, with **your** Kino address: see step 7.)*

**2. Install it.**

- **On an Android phone or tablet:** open this address in Chrome on your phone, download the file then
  tap it to install (allow Chrome to install apps if Android asks).
- **On Android TV / Google TV:**
  1. On the TV, open the **Play Store** and install the free app **Downloader** (by AFTVnews).
  2. Allow it to install apps: **Settings** › **Apps** › **Security & restrictions**
     › **Unknown sources** › turn on **Downloader**. *(The path varies a little between TVs: look for
     “Unknown sources” or “Install unknown apps”.)*
  3. Open **Downloader**, type the app's address, confirm, then choose
     **Install**. Once installed, Downloader offers to delete the file: accept.

*(To build it yourself: [android-tv/README.md](android-tv/README.md).)*

**3. Use it and update it.** Open **Kino** from the home screen. The first time, type your server's
address (for example `192.168.1.20:8080` or your `https://…` address), then sign in with your Kino
account.

- **On the TV:** **Arrows** to move; **OK** to open or play; **Back** to go back;
  **play / pause** keys during the film; **Menu** (or **Settings**) button to change the server's address.
- **Update:** for later versions, the app checks by itself whether a new APK is available
  on your server and offers **Update** in one click (your settings and account are kept).

### Access from outside (family and friends)

With this option, Kino has **its own address on the Internet**, for example **`https://mykino.duckdns.org`**.
Your family and friends open it in their browser, from home or on holiday, and sign in with their account. Nothing to
install on their side. The connection is **encrypted** (the small padlock 🔒 in the address bar).

> [!IMPORTANT]
> Kino can then be reached from the Internet: **each account must have a strong password** (at least 12
> characters, different from your other passwords), above all yours (the administrator). The download
> programs can still be reached **only** from Kino's computer.
>
> Each person can only play films from the libraries you have opened to them. In your Internet box, open only the two
> doors given below (80 and 443), **never 8096**: it leads to the server without this check.

It takes 4 things, done only once: a fixed address for the computer in your Internet box, a free web
address (DuckDNS), turning it on in Kino, and opening two “doors” in your box.

#### a) Give Kino's computer a fixed address

Your box gives an address to each device in the house (the **IPv4 Address**, see step 7), but it may
change it. You need to ask it to **always give the same one** to Kino's computer, otherwise access from
outside will stop one day without warning.

1. Note the **IPv4 Address** of Kino's computer (`ipconfig` in PowerShell, see step 7).
2. Open your box's settings page (see the table in point d), look for the **DHCP** menu and add a
   **reservation** (also called *static lease* or *fixed IP*) for Kino's computer, with
   that address. Usually, you just choose the computer in a list.

#### b) Create your web address (DuckDNS, free)

Your box has an address on the Internet, but it is a series of numbers that can change. **DuckDNS** gives a name
that is easy to remember and always follows the right address. Kino keeps it up to date by itself.

1. Go to https://www.duckdns.org and sign in with one of the accounts offered at the top of the page
   (Google, GitHub, Reddit…). It is free.
2. In the **sub domain** box, type the name you want (for example `mykino`: lower case, no spaces
   or accents; if it is taken, try another), then click **add domain**.
3. At the top of the page, next to **token**, there is a long code: this is your **DuckDNS token**. Keep the page
   open, you will copy it.

> [!CAUTION]
> This token is secret: with it, anyone could hijack your address. It goes **only** into
> Kino.

#### c) Turn on the address in Kino

In Kino, **Administration** › **Options** › **Turn on outside access**: write **the name only** (for example `mykino`),
paste the **token**, then **Turn on**. Kino takes care of everything, and may restart once.

If Windows asks to allow Docker on the networks, click **Allow**.

#### d) Open two doors in your box

When someone types your address, their request arrives at your box. The box must be told to send it to
Kino's computer. This is called **port forwarding** (or *NAT/PAT*). You need to create **two**:

| External port | Internal port | Protocol | To the device |
|---|---|---|---|
| **443** | **443** | **TCP** | Kino's computer (its IPv4 address) |
| **80** | **80** | **TCP** | Kino's computer (its IPv4 address) |

Where to find this setting (menu names vary with the model; the first four are French providers):

| Box | Settings page | Menu to look for |
|---|---|---|
| **Orange** (Livebox) | http://192.168.1.1 — password: by default, the first 8 characters of the Wi-Fi key (under the box) | **Réseau avancé** › **NAT/PAT** (and **DHCP** for point a) |
| **Free** (Freebox) | http://mafreebox.freebox.fr | **Paramètres de la Freebox** › **Gestion des ports** (and **DHCP** › *Baux statiques*) |
| **SFR** (SFR box) | http://192.168.1.1 | **Réseau** › **NAT / Translation de ports** |
| **Bouygues** (Bbox) | https://mabbox.bytel.fr | **Services de la box** › **Redirection de ports** (or *NAT/PAT*) |
| Other | Usually http://192.168.1.1 or http://192.168.0.1 | Look for “port forwarding”, “virtual server” or “NAT” |

> [!IMPORTANT]
> Some boxes (the **Bbox** in particular) use port 443 themselves for their **remote access**. In that
> case, the box's own sign-in page appears instead of Kino. Turn off **remote access** (or
> *remote administration*) in the box's settings, then check the forwarding of port 443.

> [!NOTE]
> **Some providers share one Internet address between several subscribers** (“CGNAT”), which prevents
> opening ports 80 and 443. Ask yours for a public IPv4 address. With the French provider Free: in the **subscriber area** on free.fr, **Ma Freebox** menu, click
> **Demander une adresse IP fixe V4 full-stack** (free of charge), then restart the Freebox half an hour later.

#### e) Check

1. Wait **2 minutes**: Kino gets its certificate (the padlock) by itself.
2. **Test from outside the house:** on your phone, **turn off Wi-Fi** (to switch to 4G/5G),
   then open **`https://mykino.duckdns.org`** (with your name). Kino's sign-in page should appear,
   with the padlock 🔒. Sign in.

✅ **It worked if:** Kino opens on the phone in 4G/5G, with the padlock.

> [!TIP]
> **At home**, go on using the usual address (`http://192.168.1.20:8080`, with your address):
> some boxes cannot open their own Internet address from inside.

#### f) Limit the speed to the outside (recommended)

A film sent as it is may exceed what your connection can send, or what your family's phone can receive.
Kino already recognises those watching from outside. You only have to choose the limit, once:
**Administration** › **General** › **Playing away from home**, enter **20** (a very good picture in
1080p), then **Save**. Put less if your connection sends little (ADSL: 2 or 3). At home, nothing changes.

You can also give each person a different limit: **Administration** › **Users**.

In the player, the **Quality** menu lets everyone choose a lighter picture, handy in 4G. The choice is
remembered on the device.

**For everyone, at home and away**: **Administration** › **Playback and conversion** › **Maximum
playback quality** sets the finest picture each player receives: **Original** (4K when the film is),
**1080p** or **720p**. Above that, the server shrinks the picture while playing. 1080p eases the graphics card
and is enough on a screen that is not 4K.

**Send the film to the TV (Chromecast, Google TV):** with this secure address (`https://…`), the
player offers **Play on a screen** in **Chrome**, on a computer or
an Android phone, as soon as a Chromecast or Google TV is on, on the same Wi-Fi. Choose the TV: the
film goes on there, at the same moment, and the player becomes the remote. To come back to the device, click
the button again and choose this device. Google allows this **only** from the `https://` address: at
home too, open Kino with it to cast.

**Send the film to an Apple TV (AirPlay):** on iPhone, iPad or Mac with **Safari**, the player shows the
**AirPlay** button (a screen with a triangle) as soon as an Apple TV is on, on the same Wi-Fi. Choose it:
the film goes on there, at the same moment. AirPlay works with the usual address as well as with the
`https://…` address. Subtitles the server draws into the picture (DVD, Blu-ray) show on the TV; text
subtitles (SRT) may not.

**Install Kino as an app (phone, tablet, computer):** open the `https://…` address, then **My preferences** ›
**Install Kino**. If the button is not there:

- **Android** (Chrome): **⋮** menu › **Add to Home screen** › **Install**;
- **iPhone, iPad** (Safari): **Share** button › **Add to Home Screen**;
- **computer** (Chrome or Edge): the **Install** icon at the right of the address bar.

Kino then appears with its icon and opens full screen, without the browser's bars. There is
nothing to update: the app always shows the latest version of Kino. Browsers offer
installation **only** from the `https://` address: with the home address (`http://192.168…:8080`), Kino
remains a simple web page. The same goes for
[taking films with you offline](#take-films-with-you-offline-train-plane).

#### g) Invite your family and friends

1. In Kino: **Administration** › **Users** › **Invite someone**. Choose a model (Adult,
   Child, Guest) and, if needed, adjust its limits, then **Create the link**.
2. Send them the link (**Copy the link** or **Share…**). Once remote access is set, the link uses
   your `https://mykino.duckdns.org` address: it works from the person's home.
3. They open the link, choose their name and password… and that's all. The link works only once, for
   7 days; the list of invitations says who used it.

You can also create the account yourself (**Add a user**) and send the address, the name and the
password by two different means.

**To cut access from outside:** **Administration** › **Options** › **Turn off**.
To cut access for **one** person: **Administration** › **Users**, disable or delete
their account.

### Link your Kino to others (federation)

Does someone you know have a Kino too? Link them. Everyone keeps their own server, accounts and rules, and chooses
what to show. A group of linked Kinos is called a **federation**.

**What you need:** the “Kino” key saved in **Administration** › **Keys and services**. To **create** a federation or
lend your films, you also need [access from outside](#access-from-outside-family-and-friends). To **join** and watch, you don't.

**Getting started**

1. In Kino: **Administration** › **Federation** › **Turn on federation**. It takes a minute.
2. Give your Kino a name, for example “Camille's place”. The others will see it: avoid your surname.

**You received a link**

1. **Join with a link**: paste it, then **View**. Kino shows the federation's name and who created it.
2. Tick the libraries to share, or none, then **Join**. If the button says **Ask to join**, wait to be accepted.

**You create the federation**

1. **Create a federation**: give it a name and tick what you share.
2. Under **Invite**, choose **Link for one Kino**, then **Copy the link** and send it to the person. They join right away.
   With **Link for several**, you accept each Kino one by one. A link works for 7 days.

**Seeing other people's titles**

They arrive by themselves, a minute or two after joining the federation. Under the poster, Kino writes whose they are: “At Camille”.

- **Home**: a **From other Kinos** row shows the latest arrivals.
- **Films** and **Series**: they are mixed with yours. To see only your collection, choose **Only mine**.
- **Search**: they come after your own titles.

A film you already have is not shown a second time. When a Kino is off, its titles stay visible, but darker.

At first, only **administrators** see these titles. To open them to someone else: **Administration** › **Federation** ›
**Who sees other people's titles?** Each account's age limits apply, and a title with no known age rating stays hidden from limited accounts.

**Watching a film or a series from another Kino**

Open its page and click **Play**: it is the same player as for your own films, on the computer, the phone and the TV. You go on from where you
were, even on another device, from **Resume** on the home page.

| Kino says… | Why, and what to do |
|---|---|
| This Kino is not answering right now | It is off, or its connection is down. Try again later. |
| This Kino is already lending as many films as it allows | Its owner has set a limit. Try again later. |
| The other Kino cannot send this title in a format this screen plays | Try another device: the Android app plays more formats than the browser. |
| This title is no longer shared, or the other Kino is not up to date | Its owner took it away, or needs to update Kino. |

A title from another Kino cannot be downloaded to a phone.

**Choosing how much you lend**

Watching from your Kino uses **your** connection and **your** computer. In **Administration** › **Federation** › **Open**, the
**How much you lend** card sets limits:

| Setting | At first | Good to know |
|---|---|---|
| Films at the same time, for the whole federation | 3 | Lower it if your connection is slow. |
| Of which, for any one Kino | 2 | |
| Highest speed for one film | 20 Mbit/s | A Full HD film often needs 8 to 12 Mbit/s. Go by your **upload** speed, which is lower than your download speed. |
| Convert the video when needed | Yes | This is the heaviest work. Turn it off on a small NAS. |

Just below, **Being watched from your Kino now** shows the title and the Kino playing it, never the person.

**Staying in control**

| To… | Click |
|---|---|
| Stop sharing anything, even a film being watched | **Stop right away** |
| No longer answer a Kino, in all your federations | **Block** |
| Remove a Kino (if you created the federation) | **Exclude** |
| Leave | **Leave the federation** |
| Stop everything | **Turn off**, at the bottom of the Federation page |

Members see your Kino's name and address, never who uses it. In doubt about someone? Compare over the phone the **signature**
shown on your two pages.

⚠️ **Only share what you have the right to show.** Lending protected films to other households mostly needs the consent of
their rights holders. [More about federation](docs/FEDERATION.en.md).

---

## If something goes wrong

*If Kino opens, start with **Administration** › **Server status**: it often says what is wrong.*

| What you see | What to do |
|---|---|
| The page `http://localhost:8080` does not open | Open Docker Desktop and wait for **Engine running** (green). Then, in PowerShell opened in `C:\Kino-v2\installation`: `docker compose up -d`. Wait a minute and reload the page (**F5**). |
| PowerShell says that “docker” is not recognized | Docker Desktop is not running, or the computer was not restarted after installing it. |
| PowerShell says it cannot find `.env.example` or `compose.yaml` | PowerShell is not open in the right folder. Close it and do step 4.1 again: the line must end in `C:\Kino-v2\installation>`. |
| Docker answers **The container name "/kino" is already in use** | Another installation of Kino (v1) exists on this computer. Nothing was damaged. Follow [Install Kino v2 beside Kino v1](docs/INSTALLATION.en.md). |
| Docker talks about **virtualization** | See the “Virtualization support not detected” box in step 2. |
| Kino opens but no film appears | Wait (going through them can take time). Otherwise, open **Administration** › **Libraries** › **Add a folder from this computer**: your folder must be under **Folders Kino can see**, with **In: Films** or **In: Series**. |
| A film is badly recognised (wrong poster) | Rename the file with the exact title and the year in brackets, then **Administration** › **Libraries** › **Scan all libraries**. |
| The welcome screen of step 6 no longer appears | It was interrupted after the account was created. Sign in at `http://localhost:8080`, then add your films in **Administration** › **Libraries** › **Add a folder from this computer**. |
| Another screen in the house cannot reach Kino | Check the address (`ipconfig`, IPv4 Address line), the **`:8080`** at the end, and that both devices are on the same box. Check too that you clicked **Allow** in the firewall window. |
| Kino does not open from outside | Do test in 4G/5G, with Wi-Fi off. Check the two forwardings (80 and 443) in the box, and that the computer's IPv4 address has not changed (`ipconfig`). Shared address: see the “CGNAT” box. In PowerShell, `docker logs kino-caddy` and `docker logs kino-duckdns` give clues (`KO` on the DuckDNS side = token or name badly copied). |
| The browser talks about a certificate or an “insecure” connection | Wait a few minutes after starting. If it lasts, the box is not yet sending ports 80 and 443 to Kino's computer. |
| Federation: “This Kino isn't responding” | The other Kino is off, or its access from outside does not work. Ask that person to open their own `https://…` address in 4G/5G. Check too that the whole link was copied. |
| Federation: a Kino's titles do not appear | Wait two minutes, then **Administration** › **Federation** › open the federation › **Check**. Next to its name, Kino writes how many titles it lends. If there is nothing, ask that person whether they ticked a library. If only one account does not see them, open them to it in **Who sees other people's titles?** |
| A film cannot be kept on the device | Open Kino with its `https://…` address (not `http://192.168…`): browsers keep films only with it. Check too that the feature is not turned off (**Administration** › **Features**) and that the person has the **Download** right (**Administration** › **Users**). |
| A download stopped (“interrupted”) | Kino was closed or the device went to sleep. In **My list** › **Downloaded**, start it again and keep Kino open until the end. |
| `docker compose up -d` stops on **dependency failed to start: container kino-vpn is unhealthy** | The VPN sometimes takes a minute to connect, and Docker did not wait. Wait a minute, then run `docker compose up -d` again: the services that stayed off start. |
| Nothing downloads (requests option) | The VPN is probably not connecting. In PowerShell: `docker logs kino-vpn`. If the text mentions a *key* or authentication, do step “b) Get your VPN's token” again with a **new** token, then enter it in **Administration** › **Options** › **Change the VPN or the folders**. |

**Still stuck?** On this GitHub page, click the **Issues** tab at the top, then **New issue**
(a free GitHub account is needed). Describe the step you are at, what you did and what you see
(a screenshot helps a lot). ⚠️ **Never paste the contents of your `.env` file there.**

---

## The Kino project

Kino is **free and open** software, built on [Jellyfin](https://jellyfin.org), around one
idea: your film collection deserves a beautiful, simple home that belongs entirely to you.

> **Status:** in development. It works, but things may still change.

**Golden rule:** Kino must always stay **usable and intuitive for the greatest number**: no feature
is added if it makes life harder for a non-technical user.

**What Kino wants to be:**
- **An interface for film lovers**: rich film pages, directors and filmographies, sagas, collections.
- **Easy sharing**: profiles, parental control, simple invitations, secure access for family and friends.
- **A turnkey installation**, on a PC, a NAS or a server.
- **Everywhere**: first the browser, then Android / Google TV, then other devices.
- **Compatible**: existing Jellyfin apps work with a Kino server.

**What next?** [The roadmap](docs/PLAN.en.md), with its big project: [linking several Kinos together](docs/FEDERATION.en.md).

**For the curious and for developers:** the [technical guide](docs/TECHNICAL.md), and [all the documentation](docs/README.md).
To see the interface without installing anything, open `web/index.html` in a browser: it is a demonstration with
made-up films.

**Licence:** [GNU GPL v2](LICENSE), like Jellyfin. Kino is not affiliated with the Jellyfin project.
