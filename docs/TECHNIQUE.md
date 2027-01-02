# Guide technique de Kino

🇬🇧 [In English](TECHNICAL.md) · Vous débutez ? Suivez plutôt le [guide pas à pas](../README.md).

Pour les habitués de Docker et les développeurs : installer Kino rapidement, comprendre sa construction, l'exploiter sans risque, l'étendre.

- [1. Installation rapide](#1-installation-rapide)
- [2. Vue d'ensemble](#2-vue-densemble)
- [3. Conteneurs, ports et volumes](#3-conteneurs-ports-et-volumes)
- [4. Réglages](#4-réglages)
- [5. Les services](#5-les-services)
- [6. L'interface](#6-linterface)
- [7. Sécurité](#7-sécurité)
- [8. Lecture](#8-lecture)
- [9. Demandes et téléchargements](#9-demandes-et-téléchargements)
- [10. Mises à jour et versions](#10-mises-à-jour-et-versions)
- [11. Accès depuis l'extérieur](#11-accès-depuis-lextérieur)
- [12. Développement](#12-développement)
- [13. Pourquoi c'est construit ainsi](#13-pourquoi-cest-construit-ainsi)

## 1. Installation rapide

Un Docker récent avec Compose v2, sous Linux, un NAS, Windows ou macOS.

```sh
git clone https://github.com/Oxbaxer/Kino-v2.git && cd Kino-v2/installation
cp .env.example .env
docker compose up -d
```

Ouvrez `http://<adresse>:8080` et créez le compte administrateur. Les films s'ajoutent depuis l'interface (Administration › Médiathèques › Ajouter un dossier
de cet ordinateur) : chaque dossier devient un montage de plus, en lecture seule, que Kino écrit dans un fichier Compose généré.

Si Kino v1 tourne sur la même machine, les noms de conteneurs et les ports sont les mêmes : voir [INSTALLATION.md](INSTALLATION.md).

## 2. Vue d'ensemble

1. **Le serveur** : l'image officielle de Jellyfin, à version fixée et jamais modifiée. Il tient la bibliothèque, les comptes, la lecture et la conversion. Toutes les
   applications Jellyfin continuent de fonctionner avec lui.
2. **L'interface** (`web/`, `gestion/`) : du HTML, du CSS et du JavaScript simples, servis par nginx directement depuis ce dossier.
3. **De petits services** (`services/`) : des programmes Node.js 24 sans aucune dépendance, pour ce que le serveur ne fait pas.

```
     navigateur · application web installée · application Android / télé
                 │ :8080 (maison)      https://<nom>.duckdns.org (en option)
                 ▼                               │
   ┌──────── kino-web (nginx) ────────┐ ◀── kino-caddy (HTTPS)   kino-duckdns
   │ /              web/, gestion/    │
   │ /server/       kino:8096         │  Jellyfin : API, images, vidéo
   │ /ratings/      ratings.json      │
   │ /keys-api/     kino-keys:8091    │
   │ /backup-api/   kino-backup:8092  │
   │ /cleanup-api/  kino-cleanup:8093 │
   │ /update-api/   kino-updater:8094 │
   │ /requests-api/ kino-requests:8090│ (en option)
   │ /federation-api/ kino-federation:8095, /federation/v1 :8097, /federation/play/ et /federation-play/ (films) (en option)
   └──────────────────────────────────┘
   kino-requests ─▶ TMDb · Radarr · Sonarr ─▶ Prowlarr ─▶ qBittorrent ─ gluetun (VPN)
```

## 3. Conteneurs, ports et volumes

Les fichiers sont dans `installation/`, réunis par `COMPOSE_FILE` dans `.env` (Administration › Options l'écrit) :

| Fichier | Ajoute |
|---|---|
| `compose.yaml` | `kino`, `kino-web`, `kino-ratings`, `kino-keys`, `kino-backup`, `kino-cleanup`, `kino-updater` |
| `compose.downloads.yaml` | `kino-vpn`, `kino-qbittorrent`, `kino-prowlarr`, `kino-radarr`, `kino-sonarr`, `kino-requests` |
| `compose.remote.yaml` | `kino-caddy`, `kino-duckdns` |
| `compose.nvidia.yaml` | La carte NVIDIA pour le serveur |
| `compose.intel.yaml` | La puce Intel (Quick Sync) pour le serveur ; Linux et NAS seulement |
| `compose.federation.yaml` | `kino-federation` (Administration › Fédération l'active) |

| Port | Ouvert à | Quoi |
|---|---|---|
| 8080 | le réseau | L'interface |
| 8096 | le réseau | Le serveur, pour les applications Jellyfin ; ne l'ouvrez jamais sur votre box ([pourquoi](#7-sécurité)) |
| 80, 443 | Internet, si l'accès extérieur est activé | Caddy |
| 8085, 9696, 7878, 8989 | cette machine seulement | qBittorrent, Prowlarr, Radarr, Sonarr |

Les services de Kino ne publient aucun port : on les atteint par `kino-web`.

| Données | Où |
|---|---|
| Comptes, bibliothèque, ce que chacun a vu, réglages | volume `kino-config` |
| Conversions en cours, vignettes | volume `kino-cache` (peut être perdu) |
| Journal, listes de chacun | les préférences d'affichage du serveur, donc `kino-config` |
| Clés enregistrées dans Kino, invitations | volume `kino-keys` |
| Demandes et leurs réglages | volume `kino-requests` |
| Signature de ce Kino, fédérations et membres ; reprise et « vus » des titres des autres (`watch.db`) | volume `kino-federation` ; perdu, il faut rejoindre de nouveau |
| Titres et affiches prêtés par les autres Kino | `catalog.db` et `pictures` dans ce même volume ; effacés, ils reviennent tout seuls |
| Notes ; calendrier des sauvegardes | volumes `kino-ratings`, `kino-backup` |
| Préférences de cet appareil | le stockage local du navigateur |

Les volumes portent le nom du projet en préfixe (`kino-v2-serveur_kino-config`). Les films sont montés en lecture seule, sauf le dossier principal de Kino et les dossiers que
vous autorisez, pour les seuls programmes de téléchargement.

## 4. Réglages

Presque tout se règle dans Kino. `installation/.env` garde ce dont Compose a besoin ; [.env.example](../installation/.env.example) explique chaque ligne.

| Variable | Par défaut | Rôle |
|---|---|---|
| `KINO_MEDIA` | `./media` | Dossier principal, où sont rangés les téléchargements |
| `KINO_WEB_PORT`, `KINO_PORT` | `8080`, `8096` | Ports de l'interface et du serveur ; `127.0.0.1:8096` garde le second pour cette machine |
| `TZ` | `Europe/Paris` | Fuseau horaire |
| `KINO_SERVER_VERSION` | `12.4` | Version de Jellyfin. Kino est testé avec celle-ci |
| `KINO_PROJECT` | `kino-v2-serveur` | Nom du projet, préfixe des volumes |
| `KINO_PUID`, `KINO_PGID` | `1000` | Propriétaire des fichiers écrits par les programmes de téléchargement |
| `KINO_CLEANUP_IDLE_MINUTES` | `120` | Âge auquel une conversion abandonnée est effacée |
| `KINO_FEDERATION_ADDRESS` | l'adresse DuckDNS | L'adresse `https://…` de ce Kino pour les autres, si vous utilisez votre propre proxy |
| `KINO_<PROGRAMME>_VERSION` | voir les fichiers Compose | Fixer un programme à une version |

Les clés (`OMDB_API_KEY`, `MDBLIST_API_KEY`, `TMDB_API_KEY`, `KINO_API_KEY`) peuvent être dans `.env` ; celle enregistrée dans Administration › Clés et services l'emporte.

## 5. Les services

Un dossier chacun : `server.mjs` (HTTP), des modules purs et testés, `*.test.mjs`. Les réponses sont `{ "ok": true, "data": … }` ou
`{ "ok": false, "error": "…" }`. La liste complète des adresses est en tête de chaque `server.mjs` (`ratings` n'en a pas : il écrit un fichier).

| Service | Ce qu'il fait |
|---|---|
| `ratings` | Récolte les notes IMDb et Rotten Tomatoes dans un budget quotidien ([contrat](contrats/ratings-contract.md), en anglais) |
| `keys` | Enregistre et essaie les clés, crée les invitations ; contient la vérification commune des administrateurs (`auth.mjs`) |
| `backup` | Sauvegardes automatiques, copies sur un autre disque, reprise d'une copie |
| `cleanup` | Efface les conversions abandonnées |
| `updater` | Mises à jour, options, dossiers, changement de disque : tout ce qui demande Docker |
| `requests` | Catalogue, demandes, sources, téléchargements, catégories ([contrat](contrats/requests-contract.md), en anglais) |
| `federation` | Relie ce Kino à d'autres : identité, liens, membres, porte d'entrée, catalogue des autres dans une base SQLite, lecture (nginx transporte la vidéo et demande à chaque morceau si elle est permise, port 8098) ([protocole](FEDERATION-PROTOCOL.md)) |

## 6. L'interface

- `web/` est toute l'interface de la v2. Ouverte par `web/index.html`, c'est une démonstration avec des films fictifs. Servie par nginx à l'adresse `/`, la même page reçoit quelques
  scripts de plus (`installation/web.conf`) et montre la vraie bibliothèque.
- `gestion/` contient les scripts communs aux pages, et l'administration (`gestion/admin/`, un fichier par rubrique, [contrat](contrats/admin-contract.md) en anglais).
- Ni framework, ni assemblage, ni compilation. Chaque script publie un objet global (`KinoPlayer`, `KinoEpisodes`…). On modifie un fichier, on recharge la page.
- Les textes sont écrits en français et traduits par un dictionnaire : `tr('…')` avec `web/js/lang-en.js`, `t('…')` avec `gestion/i18n/en-*.js`. Un test échoue quand
  une traduction manque.
- Les mêmes pages servent à la souris, au doigt et à la télécommande. [DESIGN.md](DESIGN.md) (en anglais) en donne les règles.

## 7. Sécurité

- **L'identité vient du serveur.** Les services reçoivent la session dans `X-Kino-Token` et demandent à Jellyfin à qui elle est. Les adresses d'administration exigent un
  administrateur ; les sessions inconnues sont limitées en nombre d'essais.
- **Les clés n'arrivent jamais au navigateur.** L'interface sait seulement si une clé existe et fonctionne.
- **Invitations** : 192 bits au hasard, un seul usage, 7 jours. Le compte créé ne peut jamais être administrateur.
- **Les téléchargements passent uniquement par le VPN** : qBittorrent n'a pas de réseau à lui.
- **`kino-updater` détient l'accès à Docker**, ce qui équivaut au contrôle total de la machine. Il ne publie aucun port, ne répond qu'aux administrateurs et ne lance que des scripts fixes ;
  ce que la page envoie est vérifié selon des formats stricts. Pour vous en passer, retirez ce service de `compose.yaml` et mettez à jour à la main.
- **La fédération, si elle est activée**, ouvre deux adresses aux autres Kino : `/federation/v1` pour les messages, tous signés, et `/federation/play/` pour les morceaux de films, avec un billet. Tout est refusé par défaut, et passe par des ports séparés de l'administration. Le conteneur est en lecture seule, sans
  privilège, et n'a pas accès à Docker. Ses limites sont écrites dans le [protocole](FEDERATION-PROTOCOL.md#9-ce-que-cela-ne-protège-pas).
- **Les essais de connexion** sont limités par nginx (10 par minute et par adresse).
- **Ce qui sort** : TMDb, OMDb, MDBList, GitHub, DuckDNS, les dépôts d'images, et les sites de recherche que vous ajoutez ; et les Kino de vos fédérations ; chacun pour sa seule fonction. Jellyfin va aussi chercher affiches et résumés.

**Les vidéos sont vérifiées titre par titre.** Jellyfin seul donne un film, son son et ses sous-titres à qui connaît son numéro interne (32 caractères hexadécimaux), même sans compte. Dans Kino,
nginx demande d'abord à Jellyfin si la session peut voir ce titre (`/_kino_title` dans `web.conf`) : sinon, la demande est refusée. Les limites par médiathèque et par âge s'appliquent donc aussi à la vidéo.

Ce qui reste ouvert :

- **Le port 8096** mène directement à Jellyfin, sans cette vérification. Il sert aux applications Jellyfin, à la maison. **Ne l'ouvrez jamais sur votre box.** Sans ces applications, fermez-le au réseau :
  dans `.env`, écrivez `KINO_PORT=127.0.0.1:8096`, puis `docker compose up -d`.
- **Les affiches** et photos se lisent sans compte quand on connaît le numéro du titre : Jellyfin est fait ainsi.
- Une lecture déjà commencée d'un seul tenant va au bout de la connexion en cours, même si l'accès est retiré entre-temps. La demande suivante est refusée.

## 8. Lecture

- La page décrit ce que l'appareil sait décoder ; le serveur envoie le fichier tel quel, ou le convertit (HLS).
- L'application Android / télé lit presque tout directement avec ExoPlayer, et transmet le son intact à la télé ou à l'ampli quand ils l'acceptent.
- Plusieurs fichiers d'un film dans son dossier sont les versions d'un seul titre ; le choix est gardé par appareil.
- Un film converti occupe environ 80 Mo de fichiers temporaires et une session matérielle ; sans puce graphique, une seule conversion 4K peut prendre tout le processeur.
- Diffusion : Cast+ (vers l'application Kino d'une télé), Google Cast et AirPlay. « Regarder ensemble » utilise SyncPlay de Jellyfin.

## 9. Demandes et téléchargements

1. Une personne demande un titre trouvé par TMDb. Un administrateur valide et choisit une source, ou laisse Kino choisir.
2. Radarr (films) ou Sonarr (séries) reçoit d'abord le titre sans surveillance : rien ne se télécharge avant la validation.
3. qBittorrent télécharge par le VPN. Le fichier terminé est lié (lien physique) dans la bibliothèque quand c'est possible, copié sinon.
4. Le partage s'arrête après la durée choisie. Un film effacé à la main n'est pas téléchargé de nouveau.

Les programmes sont reliés et réglés à chaque démarrage de `kino-requests` (`link.mjs`).

## 10. Mises à jour et versions

- **Mettre à jour maintenant** lance un conteneur de courte durée qui récupère les nouveaux fichiers (`git pull` dans une copie Git sans modification, sinon l'archive de GitHub), télécharge les images
  et relance Kino. `.env` et les volumes sont conservés.
- **À la main** : `git pull && docker compose pull && docker compose up -d && docker compose restart`.
- Avant qu'un programme change, son image et ses réglages sont mis de côté (les trois derniers) : Administration › Programmes permet d'y revenir.
- Une version est une modification de `gestion/version.json` (`AAAA.MM.JJ[.N]`). Envoyée sur `main`, elle est étiquetée et publiée par `.github/workflows/release.yml`.

Sauvegardez avant de mettre à jour : Administration › Sauvegarde, avec une copie sur un autre disque.

## 11. Accès depuis l'extérieur

`compose.remote.yaml` ajoute Caddy (certificat Let's Encrypt) et DuckDNS. Redirigez les ports TCP 80 et 443 vers la machine. Les visiteurs arrivés par là sont signalés comme
extérieurs, et la limite de débit prévue pour eux s'applique.

Pour utiliser votre propre proxy, envoyez-le vers le port 8080, jamais vers le 8096, avec les WebSockets et sans mise en tampon, et transmettez `X-Forwarded-For`. nginx ne croit cet en-tête que depuis
`172.16.0.0/12` (`set_real_ip_from` dans `web.conf`) : adaptez-le si votre proxy est ailleurs. Les navigateurs exigent HTTPS pour diffuser, installer Kino comme application et garder des films hors connexion.

## 12. Développement

```sh
node --test "tests/**/*.test.mjs" "gestion/tests/**/*.test.mjs" "services/**/*.test.mjs"
node docker/check.mjs
```

Node 24, rien à installer. GitHub lance les tests à chaque envoi. [docker/README.md](../docker/README.md) décrit le laboratoire, un Kino complet isolé du vôtre,
et [docker/federation](../docker/federation/README.md) l'essai de la fédération. L'application Android : [android-tv/README.fr.md](../android-tv/README.fr.md).

| Dossier | Contient |
|---|---|
| `web/`, `gestion/` | L'interface, les scripts communs, l'administration |
| `services/` | Les services Node |
| `installation/` | L'installation Docker |
| `docker/` | Le laboratoire et les essais |
| `android-tv/` | L'application Android et télé |
| `tests/`, `gestion/tests/`, `services/*/*.test.mjs` | Les tests |

Contributions : un test avec chaque changement, les textes de l'interface en français avec leur anglais, le code et ses commentaires en anglais, [Conventional Commits](https://www.conventionalcommits.org).
**Règle d'or :** une fonction qui complique la vie d'une personne non technicienne n'entre pas.

## 13. Pourquoi c'est construit ainsi

- **Jellyfin officiel, jamais modifié.** Kino profite de ses mises à jour et les applications existantes marchent toujours.
- **Ni framework, ni dépendance, ni compilation.** Tout le monde peut lire le code, et un `git pull` le met à jour. La fluidité vient de ce que le navigateur anime, pas du langage.
- **De petits services à côté du serveur.** Chacun peut s'arrêter sans arrêter les films.
- **Rust, plus tard.** Un seul petit programme pourrait remplacer les services Node pour économiser la mémoire d'un NAS, un service à la fois, aux mêmes adresses. L'interface n'y gagnerait rien.
