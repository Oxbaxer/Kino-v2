# Kino v2

La prochaine version de [Kino](https://github.com/Oxbaxer/Kino), le cinéma à la maison pour cinéphiles.
Ce dépôt est la nouvelle base de travail : il commence par une **maquette interactive** de la nouvelle interface.

## Voir la maquette

Ouvrez `web/index.html` dans un navigateur récent (Chrome, Edge, Firefox ou Safari), ou servez le dossier `web/` :

```
npx serve web
```

Rien à installer, aucune connexion nécessaire : les affiches sont dessinées par la maquette elle-même.

Essayez :

- **Survolez ou parcourez les affiches** : toute la pièce prend la couleur du film.
- **Cliquez sur une affiche** : elle s'agrandit et devient la page du film.
- **Une série** (Séries › The Bear, Dark…) : les saisons, les épisodes déjà vus, celui « À suivre », et l'épisode suivant proposé à la fin.
- **Lecture** : le lecteur est une seule barre de verre qui s'efface quand vous regardez.
- **Ctrl K** ou **/** : la recherche.
- **Les flèches du clavier** : tout se parcourt comme avec une télécommande.
- **Le bouton soleil** (Ambiance) : le verre en « Intense », « Léger » ou « Opaque », et le mouvement « Fluide » ou « Réduit ».

## Ce qui change

| Kino aujourd'hui | Kino v2 |
|---|---|
| Quatre thèmes décorés (Palais, Programme…) | Une seule matière : du verre posé sur l'image du film |
| Barre de menu pleine largeur | Un îlot de verre flottant, une « lentille » qui glisse vers l'onglet choisi |
| Étagères 3D | Des affiches nettes, qui s'élèvent avec un ressort au survol ou à la télécommande |
| Pages qui se remplacent | Des transitions : l'affiche devient la page du film |
| Lecteur avec beaucoup de boutons | Une barre unique ; audio et sous-titres dans un volet |

Le détail des choix (couleurs, verre, mouvement, accessibilité) est dans [docs/DESIGN.md](docs/DESIGN.md).
La proposition technique (et la place de Rust) est dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Pour tout le monde

La règle d'or de Kino ne change pas : rester simple et agréable pour le plus grand nombre.

- Sur une box TV peu puissante, Kino choisit tout seul le verre « Opaque » et le mouvement « Réduit ».
- Si votre appareil demande moins d'animations ou moins de transparence, Kino le respecte.
- Tout se fait à la souris, au doigt, au clavier ou à la télécommande.

## Licence

GPL-2.0, comme Kino.
