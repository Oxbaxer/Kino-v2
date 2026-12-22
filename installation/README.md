# Installation complète de Kino v2

Le serveur, l'interface et les services, sans rien d'autre que ce dépôt et Docker. Cette page est l'aide-mémoire, pour Windows, Linux ou un NAS ; le guide détaillé, pas à pas, est dans le [README](../README.md).

**Attention** : sur un ordinateur où Kino v1 tourne déjà, n'utilisez pas ce dossier. Les noms et les adresses sont les mêmes et Docker refusera de démarrer. Pour essayer la v2 à côté de la v1, suivez [docs/INSTALLATION.md](../docs/INSTALLATION.md).

1. Copiez `.env.example` sous le nom `.env`. Rien à y écrire.
2. Dans ce dossier :

```powershell
docker compose up -d
```

3. Ouvrez `http://localhost:8080` : Kino vous guide pour créer votre compte, puis choisir vos dossiers de films (d'autres s'ajoutent plus tard dans Administration › Médiathèques). `KINO_MEDIA`, dans `.env`, est le dossier où vont les téléchargements. Depuis un autre appareil, remplacez `localhost` par l'adresse de l'ordinateur.

En option, à ajouter dans `.env` comme l'explique le début de chaque fichier : les demandes et téléchargements (`compose.downloads.yaml`), l'accès hors de la maison (`compose.remote.yaml`), une carte graphique NVIDIA (`compose.nvidia.yaml`).

L'application Android et TV se fabrique avec `android-tv/build.sh` ; elle est ensuite proposée dans Kino.

Pour mettre à jour : Administration › Mise à jour › **Mettre à jour maintenant**. À la main : `git pull`, puis de nouveau la commande ci-dessus.
