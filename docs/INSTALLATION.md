# Installer Kino v2 à côté de Kino v1

🇬🇧 [In English](INSTALLATION.en.md)

Pour essayer la v2 avec vos films et vos comptes, sans arrêter la v1. Si vous n'avez pas Kino v1, suivez plutôt le [guide complet](../README.md).

## Ce qui change sur le serveur

- Un seul ajout : un petit serveur web (`kino-v2-web-1`) qui sert les pages de la v2 à l'adresse `http://<adresse du PC>:8082`.
- Rien n'est modifié dans Kino v1 : ni ses conteneurs, ni ses réglages, ni ses fichiers. Il reste à son adresse habituelle.
- Le nouveau conteneur ne garde aucune donnée et n'a ni clé ni accès à Docker. Pour les films, les comptes et les services, il s'adresse à Kino v1.

## Ce qu'il faut savoir

- **C'est votre vraie bibliothèque.** Ce que vous faites dans la v2 (reprise, « vu », journal, « Ma liste », demandes) se retrouve dans la v1, et inversement.
- **Les boutons d'administration agissent pour de vrai**, comme dans la v1.
- Chacun se connecte une fois à la nouvelle adresse avec son compte habituel. Les réglages propres à l'appareil (préférences, téléchargements) repartent de zéro.
- **À la maison seulement** : l'adresse Internet continue d'ouvrir la v1.
- Les vidéos passent par Kino v1, qui ne vérifie pas chaque titre comme le fait l'installation complète de la v2 ([détails](TECHNIQUE.md#7-sécurité)).
- Si Kino v1 est arrêté, la v2 s'ouvre mais ne trouve plus le serveur.
- La v2 suit le dossier `Kino-v2` : une modification de ses pages est visible dès que la page est rechargée.

## Installer

1. Dans Kino v1, faites une sauvegarde : Administration › Sauvegarde.
2. Téléchargez Kino v2 si ce n'est pas fait : sur [sa page GitHub](https://github.com/Oxbaxer/Kino-v2), bouton vert **`<> Code`** › **Download ZIP**, puis extrayez-le dans `C:\` et renommez le dossier `Kino-v2`.
3. Dans l'Explorateur, ouvrez `Kino-v2\docker\serveur`, cliquez dans la barre d'adresse, tapez `powershell` et appuyez sur **Entrée**. Kino v1 doit être en marche. Puis :

```powershell
docker compose --env-file ../empty.env up -d
```

4. Ouvrez `http://localhost:8082` sur le PC, puis l'adresse du PC suivie de `:8082` sur les autres appareils. Dans l'application Android, tapez cette adresse dans « Changer de serveur ».

## Revenir en arrière

Dans la même fenêtre PowerShell :

```powershell
docker compose --env-file ../empty.env down
```

Le conteneur disparaît et la v1 n'a pas bougé. Le journal, la liste et les reprises enregistrés pendant l'essai restent sur le serveur.

## Plus tard : à la place de la v1

Une fois la v2 adoptée, arrêtez la v1 (`docker compose down` dans son dossier `docker`, sans l'option `-v` : ses données restent), puis suivez le [guide complet](../README.md). La v2 repart alors d'une installation neuve : vos films restent où ils sont, et vous recréez les comptes.
