# De Kino v1 à Kino v2 : audit et plan d'action

Audit du 22 décembre 2026, fait en comparant le code des deux versions, fonction par fonction.
« Fait » veut dire : écrit, et essayé sur la démo ou sur un faux serveur. Les essais sur un vrai compte restent à faire.

## Où en est la v2

| Domaine | Déjà dans la v2 | Manque encore |
|---|---|---|
| Accueil et bibliothèque | Rangées, ordre par profil, filtres, tri, Explorer (sagas, cinéastes, décennies, genres), Carte des liens, Ce soir, photo et biographie des personnes | Rien de connu |
| Fiche d'un film | Notes, image et son, reprise, journal, liste, distribution, saga | Favoris, titre d'origine, noms de versions en français (lot 1, fait) |
| Séries | Saisons, épisodes, reprise, enchaînement | Marquer un épisode ou une saison « vu », lecture aléatoire, résumés, bonus à part, distribution (lot 1, fait) |
| Lecteur | Pistes, décalage, chapitres, coin, raccourcis N P C G H | Volume, reprise après une coupure du réseau, touches de la télécommande, gestes du doigt, qualité en mots clairs (lot 1, fait) |
| Diffusion | Cast+, Google Cast, AirPlay | Continuer à parcourir Kino pendant que le film passe sur la télé (lot 1, fait) |
| Hors connexion | Film, épisode ou saison entière, reprise, retrait, épisodes regroupés par série et enchaînés, affiches sans réseau | Rien de connu |
| Souhaits, journal, avatars, invitations | Tout | Rien de connu |
| Administration | Les 23 rubriques, le point d'alerte du bouclier | Rien de connu |
| Application installable | Icône, nom, installation depuis « Mes préférences », ouverture sans réseau | Rien de connu |
| Première installation | Compte, dossiers, installation reprise après une panne, page d'attente pendant le démarrage et l'analyse | Rien de connu |
| Application Android et TV | Lecteur natif, pistes, qualité, coin, épisodes enchaînés, téléchargements, diffusion, bouton Retour, mise à jour, changement de serveur | Rien de connu |
| Anglais | L'administration seulement | Toute l'interface |
| Mise en service | Un laboratoire séparé | Installer la v2 sur le vrai serveur, avec retour possible à la v1 |

Laissé de côté exprès : les quatre thèmes et l'étagère en relief de la v1, remplacés par le verre et l'ambiance de la v2.

## Le plan

L'ordre suit l'usage : d'abord ce qui gêne chaque soir, la mise en service à la fin.

1. **Séries et lecteur** : les lignes « Fiche d'un film » (favoris, titre d'origine, versions), « Séries », « Lecteur » et « Diffusion » ci-dessus.
2. **Finitions du quotidien** : saison entière hors connexion, affiches sans réseau, photo et biographie des personnes, alerte du
   bouclier, application installable.
3. **Première installation** dans le style de la v2.
4. **Application Android et TV** : relier le lecteur natif aux pages de la v2, puis essayer sur un vrai téléphone et une vraie télé.
5. **Anglais** : à faire quand les textes ne bougent plus, sinon tout est à traduire deux fois.
6. **Mise en service** ([préparée](INSTALLATION.md), pas encore installée) : la v2 à côté de la v1 sur le vrai serveur, puis à sa place, avec un retour en un clic. Demande votre accord.

## Avancement

- **Lot 1 : fait le 22 décembre 2026**, essayé sur un faux serveur et sur la démo, en grand écran, en taille téléphone et en mode télé.
  - Séries : « vu » par épisode et par saison, lecture aléatoire de toute la série, résumés, noms des saisons, bonus à part, distribution.
    Corrigé au passage : les bonus passaient avant le premier épisode, et l'épisode proposé était le premier non vu au lieu du suivant.
  - Fiche : favoris (et leur filtre dans Films et Séries), titre d'origine, versions nommées en français.
  - Lecteur : volume, plein écran au clavier, touches des télécommandes, double appui du doigt, reprise après une coupure,
    messages clairs, qualités nommées.
  - Diffusion : « Réduire » garde la télécommande dans un coin pendant que l'on parcourt Kino.
  - Reste à essayer : un vrai compte, un vrai téléphone, une vraie télécommande, un vrai Chromecast.
- Lot 2 : fait le 22 décembre 2026, essayé sur un faux serveur. Restent à voir : un vrai compte, un vrai téléphone, l'installation réelle.
- Lot 3 : fait le 22 décembre 2026, essayé sur un faux serveur, puis sur un vrai Jellyfin neuf et temporaire. Reste à voir : un vrai téléphone, une vraie télécommande.
- Lot 4 : liaison écrite le 22 décembre 2026 et essayée avec une fausse application sur un faux serveur. L'application installée n'a pas besoin de changer. Le propriétaire l'a ensuite essayée avec la vraie application, sur le réseau de la maison : « c'est fonctionnel » (sans détail par appareil ni par fonction).
