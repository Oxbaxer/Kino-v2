# Kino v2

Le cinéma à la maison pour cinéphiles : votre collection de films et de séries, sur tous vos écrans.
Ce dépôt contient tout Kino v2 : l'interface, les services, l'application Android et TV, et l'installation. Il ne dépend d'aucun autre.

- **Installer Kino v2** : [installation/README.md](installation/README.md)
- **L'essayer à côté de Kino v1** : [docs/INSTALLATION.md](docs/INSTALLATION.md)
- **Le laboratoire de test** : [docker/README.md](docker/README.md)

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
- **Un film** (Blade Runner 2049) : l'heure de fin, l'image et le son en clair, le choix de la version, « Vu », et les autres films du même réalisateur.
- **Films et Séries** : les filtres « Pas encore vus », « Commencés », « Moins de 2 h », le tri, et « Au hasard » ; les affiches glissent vers leur nouvelle place.
- **Journal** (depuis « Ma liste ») : ce que vous avez vu, mois par mois, avec des étoiles et un mot pour chaque film, le mur des affiches de l'année et quelques chiffres. Le bouton « Vu » d'un film l'y ajoute avec la date du jour, et la page du film rappelle quand vous l'avez vu et ce que vous en avez pensé.
- **Lecture confortable** (Ambiance) : grand texte et contraste renforcé, pour lire de loin ou avec une vue fatiguée.
- **Bande-annonce** sur chaque fiche, avec « Regarder le film » pour enchaîner sur le film lui-même.
- **Chapitres** (dans le lecteur) : repères sur la barre, une image en survolant la barre, et une bande d'images pour sauter à un chapitre.
- **Écran de veille** (Ambiance) : après 5 ou 15 minutes sans rien toucher, les images de vos films défilent lentement, avec leur titre et l'heure ; une touche suffit pour revenir.
- **Diffuser sur un écran** (bouton dans le lecteur) : envoyez le film sur la télé du salon ou un Chromecast ; votre téléphone devient la télécommande.
- **Code de la maison** : le profil Enfants demande un code à 4 chiffres pour passer à un autre profil ; le propriétaire le choisit, et l'active ou non pour chaque profil, dans Serveur › Personnes.
- **Mes préférences** (depuis « Qui regarde ? ») : pour chaque profil, le son préféré, quand afficher les sous-titres, leur taille et leur style avec un aperçu, et l'épisode suivant lancé tout seul ou non ; le lecteur les suit.
- **Notifications** (cloche en haut à droite) : une demande arrivée ou refusée, un nouvel épisode, une invitation à regarder ensemble ; le nombre de non lues s'affiche, toucher une notification y mène.
- **Que regarder ce soir ?** (accueil) : trois questions (le temps, l'envie, nouveau ou déjà aimé), puis une suggestion avec ses raisons, « Lancer » ou « Une autre idée ».
- **Téléchargés** (flèche ↓ sur la page d'un film) : gardez un film sur l'appareil pour le regarder sans connexion ; vous choisissez la qualité selon la place, et la page « Téléchargés » (depuis Ma liste) montre la place restante, la progression et permet de supprimer.
- **Regarder ensemble** (bouton à deux personnages sur la page d'un titre) : invitez des membres de la maison ; chacun dit qu'il est prêt, la lecture part pour tout le monde, une pause vaut pour tous, et des réactions montent à l'écran.
- **Souhaits** : les plateformes de streaming (une page par plateforme, à trier), le catalogue de ce qui n'est pas encore chez vous, la fiche pour demander un titre (ou certaines saisons d'une série), et « Mes demandes » qui suit chaque demande jusqu'à son arrivée.
- **Ma liste** : « Pour ce soir » selon le temps que vous avez, l'ordre que vous choisissez en faisant glisser les affiches (ou avec « Ranger »), et « Annuler » après un retrait.
- **L'accueil** : les films à l'affiche se succèdent (les petits traits permettent de choisir), et « Reprendre » montre de grandes images qui lancent la lecture où vous vous étiez arrêté.
- **Qui regarde ?** (cliquez sur l'avatar en haut à droite) : choisissez un profil, son rond s'envole dans le coin. Chaque profil a sa liste, ce qu'il a vu, où il en est et ses demandes.
- **Serveur** (depuis « Qui regarde ? », sur votre profil) : tout va bien en une phrase, le disque, qui regarde quoi, les demandes à valider ou refuser avec une raison simple, les téléchargements en direct ; et « Personnes » : ce que chacun peut faire, en interrupteurs simples (dont « Administrateur » : seuls les administrateurs voient le bouclier, en haut à droite, qui ouvre la page Serveur), et « Inviter quelqu'un » ; et « Réglages » : les demandes, l'image hors de la maison, la sauvegarde, les mises à jour, l'accès à distance et la place sur le disque, chaque choix expliqué en une phrase. Essayez le profil Enfants : il ne voit que les titres tout public et ne fait pas de demandes.
- **Glisser une rangée à la souris** : elle suit la main puis s'arrête en douceur sur une affiche.
- **Lecture** : le lecteur est une seule barre de verre qui s'efface quand vous regardez.
- **Ctrl K** ou **/** : la recherche.
- **Les flèches du clavier** : tout se parcourt comme avec une télécommande.
- **Carte des liens**, depuis la page d'un film : les titres de votre collection qui partagent un réalisateur, un acteur ou une saga.
- **Réduire** (ou la touche I) : le film continue dans un coin pendant que vous parcourez Kino.
- **Télécharger une saison entière** (avec un serveur) : elle se range sous sa série dans « Téléchargés », et se regarde sans réseau.
- **Installer Kino** : dans « Mes préférences », pour l'avoir parmi vos applications.
- **Mes préférences** : l'allure des sous-titres, et les rangées de l'accueil que vous gardez, dans l'ordre que vous voulez.
- **Dans le lecteur** : N et P pour l'épisode suivant ou précédent, C pour les sous-titres, G et H pour les avancer ou les retarder (avec un serveur).
- **Le bouton soleil** (Ambiance) : le verre en « Intense », « Léger » ou « Opaque », et le mouvement « Fluide » ou « Réduit », et l'écran « Ordinateur » ou « Télé » (plus grand, pour la télécommande vue du canapé).

## Ce qui change

| Kino aujourd'hui | Kino v2 |
|---|---|
| Quatre thèmes décorés (Palais, Programme…) | Une seule matière : du verre posé sur l'image du film |
| Barre de menu pleine largeur | Un îlot de verre flottant, une « lentille » qui glisse vers l'onglet choisi |
| Étagères 3D | Des affiches nettes, qui s'élèvent avec un ressort au survol ou à la télécommande |
| Pages qui se remplacent | Des transitions : l'affiche devient la page du film |
| Lecteur avec beaucoup de boutons | Une barre unique ; audio et sous-titres dans un volet |

Le détail des choix (couleurs, verre, mouvement, accessibilité) est dans [docs/DESIGN.md](docs/DESIGN.md).
Ce qui manque encore par rapport à Kino v1, et l’ordre des travaux, sont dans [docs/PLAN.md](docs/PLAN.md).
La proposition technique (et la place de Rust) est dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Pour tout le monde

La règle d'or de Kino ne change pas : rester simple et agréable pour le plus grand nombre.

- Sur une box TV peu puissante, Kino choisit tout seul le verre « Opaque » et le mouvement « Réduit ».
- Si votre appareil demande moins d'animations ou moins de transparence, Kino le respecte.
- Tout se fait à la souris, au doigt, au clavier ou à la télécommande.

## Licence

GPL-2.0, comme Kino.
