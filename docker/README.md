# Kino v2 en local

[Kino v2 avec Jellyfin](http://127.0.0.1:18765/) et la [démonstration](http://127.0.0.1:18765/index.html#/) utilisent la même interface et les mêmes commandes de lecture. La première adresse charge la bibliothèque du compte Jellyfin actif. La seconde utilise les films fictifs. Le laboratoire reste indépendant du serveur habituel.

## Premier essai

1. Ouvrez [l’administration du laboratoire](http://127.0.0.1:18765/#/serveur) sur le PC hôte. Après connexion, le bouclier ouvre la vue d’ensemble. Choisissez « Toutes les rubriques » pour accéder aux 23 outils sans quitter la maquette.
2. Choisissez « Commencer » et créez un compte de test avec un mot de passe distinct. Ne saisissez aucune clé de votre installation habituelle.
3. Choisissez Films pour /media/Films et Séries pour /media/Series. Laissez les autres dossiers sur « Ne pas ajouter ».
4. Une fois l’installation terminée, revenez à Kino v2 par le lien en haut de page. Lancez Kino Lab et le premier épisode de Kino Essais dans le lecteur en verre de la maquette. Les deux mires silencieuses durent environ 30 secondes.
5. Ouvrez Utilisateurs, créez un compte de test limité à Films puis vérifiez dans une fenêtre privée que ce compte ne voit ni la série ni l’administration.
6. Retrouvez [l’accueil v2](http://127.0.0.1:18765/) avec le lien de retour. Le bouclier permet ensuite de revenir à l’administration.

## Périmètre

Le bouclier ouvre la vue Serveur de la v2. Les données de la bibliothèque, des utilisateurs et des réglages proviennent du laboratoire. Les 23 rubriques sont intégrées à la navigation de la v2, sous « Au quotidien », « Ma collection », « Réglages » et « Maintenance ». La connexion et les invitations utilisent la maquette. La première installation du serveur se fait aussi dans la v2. Pour changer de compte, ouvrez votre avatar et choisissez « Changer de profil ou se déconnecter ». Seuls les profils publics apparaissent avant la connexion. Un profil masqué peut saisir son nom via « Autre profil » ou le formulaire de connexion.

Pour essayer une invitation, ouvrez votre avatar puis « Inviter quelqu’un ». Choisissez les droits et ouvrez le lien dans une fenêtre privée sur le même ordinateur. Les liens du laboratoire ne sont pas accessibles depuis un autre appareil. Ne partagez aucun lien de test réel ni capture contenant son code. Le journal et « Ma liste » sont enregistrés sur le serveur du laboratoire, comme dans Kino v1. Les préférences et l’ordre de la liste restent sur l’appareil. Sans accès à Internet, le catalogue de « Souhaits » et les notes des critiques restent vides dans le laboratoire. Les données du laboratoire sont stockées dans ses propres volumes. Les requêtes vers Jellyfin sont exclues du journal d’accès du serveur web.

Pour un essai sur un téléphone ou une télé, ouvrez le laboratoire au réseau de la maison, avec l'adresse de ce PC à la place de `192.168.x.x` :

```powershell
$env:KINO_LAB_LAN='192.168.x.x'; docker compose --env-file empty.env -p kino-v2-lab -f compose.yaml -f compose.lan.yaml up -d --no-deps web
```

Pour le refermer :

```powershell
docker compose --env-file empty.env -p kino-v2-lab -f compose.yaml up -d --no-deps web
```

Sans cette ouverture, seul le port local 18765 est publié. Les services internes ne disposent pas de sortie Internet. Les catalogues d’extensions, les notes externes, les recherches en ligne et les téléchargements réels sont donc indisponibles. Radarr, Sonarr, Prowlarr et qBittorrent ne sont pas raccordés. Les pages de mise à jour et de gestion des programmes n’ont aucun accès au moteur Docker. Ces limites peuvent produire des alertes dans État du serveur. Aucun accès depuis un autre appareil.

## Commandes PowerShell

Depuis le dossier Kino-v2/docker avec Docker Desktop et Node installés.

```powershell
node check.mjs
docker compose --env-file empty.env -p kino-v2-lab -f compose.yaml up -d --wait
node samples.mjs
node check.mjs --live
```

Pour tester les chapitres, les sous-titres, la reprise et les épisodes successifs, utilisez `node samples.mjs --extended` après les deux premières mires. Lancez ensuite une analyse des médiathèques dans le laboratoire. Kino Projection dure quatre minutes et comprend trois chapitres et une piste de sous-titres externe. Kino Entracte dure douze minutes pour les essais de reprise. Kino Essais dispose alors de deux épisodes.

Le contrôle en ligne ne crée aucun compte. Les fichiers vidéo existants sont conservés. Pour arrêter le laboratoire en conservant toutes ses données, utilisez la commande suivante.

```powershell
docker compose --env-file empty.env -p kino-v2-lab -f compose.yaml stop
```
