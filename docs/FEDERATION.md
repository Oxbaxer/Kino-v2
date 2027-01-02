# La fédération : des Kino reliés entre eux

🇬🇧 [In English](FEDERATION.en.md)

**État au 2 janvier 2027 :** les Kino peuvent **se relier** (lot 1), **voir les titres des autres** (lot 2) et **les lire** (lot 3). Chacun choisit ce qu'il partage et combien il prête, peut couper, bloquer ou partir.
Un même film présent chez plusieurs ne propose pas encore toutes ses copies : c'est le lot 4. Pas à pas : [le guide](../README.md#relier-votre-kino-à-dautres-la-fédération). Le langage, pour les développeurs : [comment les Kino se parlent](FEDERATION-PROTOCOL.md).

## L'idée

Des Kino indépendants, chez des personnes différentes, choisissent de se montrer une partie de leur catalogue. Chacun garde son serveur, ses comptes et ses règles,
et se retire quand il veut. Pour la personne qui regarde, rien de nouveau à apprendre : elle a plus de titres, avec la mention « Chez Sam ».

Kino s'adresse à beaucoup de gens qui ne se connaissent pas. La fédération est donc pensée dès le départ pour **des milliers de Kino et un grand nombre de fédérations
séparées**, pas pour deux amis. Une même fédération doit pouvoir réunir une centaine de Kino sans ralentir.

## Les principes

1. **Ton Kino d'abord.** Un titre présent chez toi se lit chez toi. Si tous les autres s'éteignent, rien ne change pour ta collection.
2. **Rien n'est partagé par défaut.** L'administrateur coche les médiathèques, fédération par fédération.
3. **On regarde, on ne touche pas.** Un autre Kino ne peut ni modifier, ni supprimer, ni télécharger pour garder.
4. **Ce qu'on te partage ne se repartage pas.** Un Kino ne montre aux autres que ses propres fichiers.
5. **Aucun serveur central.** Le projet Kino n'héberge rien, ne voit rien et ne peut rien couper.
6. **Le moins possible sort de chez toi.** L'autre voit qu'un titre est lu depuis ton Kino, jamais par qui.
7. **Un langage public et numéroté.** La façon dont les Kino se parlent est [documentée](FEDERATION-PROTOCOL.md), pour que des versions différentes s'entendent.

## Comment ça marche

**Une identité par Kino.** Chaque Kino se crée une signature secrète. Il est reconnu par elle, pas par son adresse : il peut changer de box, de nom ou d'appareil et rester membre.

**Rejoindre avec un lien.** L'administrateur crée une fédération (« La famille », « Le ciné-club ») et envoie un lien. L'autre le colle dans son Kino, voit qui il rejoint,
choisit ce qu'il partage, et c'est fait. La liste des membres est signée et circule entre eux : pas besoin de se relier à chacun un par un. Un ou plusieurs responsables
acceptent et excluent. Chacun peut aussi bloquer un Kino, ou quitter la fédération, sans demander à personne.

**Une porte d'entrée à part.** Les autres Kino n'atteignent jamais le serveur Jellyfin. Ils passent par une porte qui vérifie leur signature, puis vérifie **pour chaque demande** que
le titre est dans une médiathèque partagée avec leur fédération. Tout le reste est refusé. L'essai a montré que cette porte est indispensable : voir plus bas.

**Un catalogue rangé chez soi.** Chaque Kino reçoit la liste des titres partagés et la garde dans une petite base de données locale. Il ne redemande ensuite que ce qui a changé. Les pages lisent
cette base : l'accueil reste rapide, même si des membres sont lents ou éteints. Ce qui voyage : titre, résumé, genres, année, âge, réalisateur, acteurs, qualité, langues, liste des épisodes. Jamais
l'emplacement des fichiers, ni qui regarde quoi. Les affiches viennent quand une page les montre, et sont gardées ensuite (300 Mo au plus).

**La vidéo.** Elle part du Kino qui a le fichier, passe par le tien, puis arrive sur ton écran. Les clés restent ainsi hors du navigateur, et le téléphone, la télé et le Chromecast
n'ont rien à savoir de la fédération. Hors de chez toi, ce détour utilise aussi ta connexion : une lecture directe viendra ensuite (lot 6).

**À chaque morceau, une question.** Un film part par morceaux de quelques secondes, ou de 4 Mo. Avant chacun, le Kino qui prête vérifie que le partage tient toujours. Le tien ne reçoit qu'un billet, qui n'ouvre que ce
film ; ton navigateur ne voit ni ce billet, ni l'adresse de l'autre Kino.

## Un film présent sur plusieurs serveurs

Il n'apparaît **qu'une fois**. Kino reconnaît un film par son numéro TMDb ou IMDb, pas par son nom, qui change selon les langues. Sans numéro, il n'est pas réuni : mieux vaut un
doublon qu'une erreur.

Kino choisit la copie à lire dans cet ordre :

1. la tienne, si tu en as une ;
2. celle d'un Kino joignable en ce moment ;
3. celle que ton écran lit sans conversion, et dont la connexion suit ;
4. la meilleure image, avec ta langue ;
5. le Kino le moins occupé, pour répartir l'effort.

Sur la fiche, « Version » permet de choisir soi-même : « 4K HDR · chez Sam », « 1080p · chez toi ». Si une copie ne répond plus, Kino propose de reprendre au même endroit sur une autre.

## Une série complétée différemment selon les serveurs

On réunit **épisode par épisode** :

| | Chez toi | Chez Sam | Chez Alex | Ce que tu vois |
|---|---|---|---|---|
| Saison 1 | 1 à 10 | 1 à 10 | | 1 à 10, lus chez toi |
| Saison 2 | 1 à 4 | 1 à 8 | 5 à 10 | 1 à 4 chez toi, 5 à 8 chez Sam ou Alex, 9 et 10 chez Alex |
| Saison 3 | | | 1 à 10 | 1 à 10 chez Alex |

Les épisodes s'enchaînent d'un serveur à l'autre. Kino garde si possible la même source d'un épisode au suivant, pour ne pas changer d'image ou de voix. Un épisode absent partout est
signalé comme manquant.

**Le piège : une série découpée autrement**, comme certains animés (47 épisodes en une saison ici, en trois saisons là). Kino compare le numéro propre à chaque épisode, puis saison et épisode, puis la
date de diffusion. Si ces indices se contredisent, **il ne mélange pas** : la fiche propose « Chez toi » ou « Chez Sam », chacun avec son découpage. Un administrateur peut corriger, et Kino s'en souvient.

## Les autres questions

| Question | Réponse |
|---|---|
| Où vont la reprise et les « vus » ? | Chez toi, par titre et non par fichier. Si le film arrive un jour dans ta bibliothèque, tu reprends au même endroit. Le journal, lui, ne note encore que tes propres titres. |
| Un Kino est éteint ? | Ses titres sont grisés. Après quelques jours, ils quittent l'accueil. |
| Quelqu'un coupe le partage ? | Plus rien ne part, même au milieu d'un film. Ton lecteur finit ce qu'il avait déjà reçu, puis s'arrête. Ta reprise reste. |
| Combien de lectures à la fois ? | Chaque administrateur fixe un nombre et un débit, par fédération et par Kino. C'est ainsi qu'il garde de la place pour sa maison : Kino ne ralentit pas un prêt tout seul. |
| Qui convertit la vidéo ? | Celui qui a le fichier. Il peut le refuser, ce qui compte sur un petit NAS. |
| Et les enfants ? | Les limites d'âge de ton Kino s'appliquent partout. Un titre sans âge connu leur est caché. |
| Et les demandes ? | Souhaits indique « Déjà disponible chez Sam » avant de proposer un téléchargement. |
| Garder un titre hors connexion ? | Non : ce serait une copie. |
| Un membre se comporte mal ? | Limites, blocage par n'importe quel membre, exclusion par un responsable, et un journal de ce qui a été lu depuis chaque Kino. |
| Un Kino est piraté ? | Sa signature est refusée partout dès son exclusion. Il n'a jamais vu que les médiathèques partagées. |

## Ce que l'essai a montré

Deux vrais serveurs Jellyfin isolés, une fausse connexion Internet entre eux avec son délai, et la porte et le relais d'essai ([docker/federation](../docker/federation/README.md)).

| Question | Mesure |
|---|---|
| Lire, avancer, convertir, sous-titrer à travers deux Kino ? | Tout fonctionne. |
| Le détour par son propre Kino ralentit-il ? | Non : 117 ms au lieu de 113 pour avancer dans un film, avec 100 ms de délai entre les maisons. |
| Un titre non partagé reste-t-il fermé ? | Par la porte, oui. **Par Jellyfin seul, non** : il donne une vidéo à qui connaît son numéro interne, même sans compte. |
| Couper agit-il pendant un film ? | Oui, avec la porte. Désactiver seulement le compte dans Jellyfin n'arrêtait pas la vidéo. |
| Les clés arrivent-elles au navigateur ? | Non, ni dans les adresses, ni dans les réponses. |
| Que coûte le relais ? | Le débit suffit largement (plus de 2 000 Mbit/s), mais un relais en Node monte à 160 Mo de mémoire avec 30 lecteurs. Trop pour un NAS. |
| Cent Kino de 2 000 titres ? | 188 000 exemplaires tiennent dans 35 Mo. Une recherche prend 13 ms, et le départ d'un membre 46 ms. |

Ce que l'on en retient :

- **la porte est obligatoire**, et décide titre par titre ;
- **nginx transportera la vidéo**, et le service décidera seulement si elle est permise ;
- **le tri se fait sur le serveur**, dans une base locale. Charger tout le catalogue dans la page, comme aujourd'hui, ne tiendrait pas à cent Kino.

Depuis la version 2027.01.02.2, Kino fait déjà cette vérification pour ses propres utilisateurs ([sécurité](TECHNIQUE.md#7-sécurité)).

**Le lot 2, mesuré** avec le vrai catalogue de Kino ([catalogue.mjs](../docker/federation/catalogue.mjs), sur un PC) : 100 Kino, 200 000 exemplaires, 22 700 films différents proposés.

| Question | Mesure |
|---|---|
| Préparer l'accueil ? | 38 ms la première fois, 9 ms ensuite. |
| Ouvrir Films, ou changer de tri ? | 30 à 50 ms. |
| Chercher ? | 180 à 240 ms la première fois. |
| Place sur le disque, mémoire ? | 330 Mo et 180 Mo. Avec trois Kino, le service tient dans 25 Mo de mémoire. |

**Le lot 3, mesuré** entre trois vrais Kino sur un PC, avec de petits films d'essai :

| Question | Mesure |
|---|---|
| Première image d'un film converti ? | 1,4 à 1,7 seconde. |
| Le transport freine-t-il ? | Non : plus de 1 200 Mbit/s sans limite de débit. |

Pas encore essayé : une vraie connexion entre deux maisons, un téléphone, une télé, une carte graphique, un NAS, et cent vrais Kino (la mesure porte sur leur catalogue seul ; trois vrais Kino ont été reliés).

## Les vraies difficultés

1. **Être joignable.** Pour prêter, un Kino doit être atteint depuis Internet, donc avec une box réglée. Trop de gens s'arrêteraient là. Un Kino non joignable doit pouvoir ouvrir lui-même la liaison
   vers un membre joignable, sans rien régler. C'est indispensable pour le grand public, et cela vient donc avant les grandes fédérations.
2. **Le débit d'envoi** de celui qui prête. Un film en 1080p demande souvent 5 à 15 Mbit/s, un film en 4K 50 et plus.
3. **Le droit.** Donner accès à des films protégés à d'autres foyers n'est le plus souvent pas permis sans l'accord des ayants droit, et la copie privée ne couvre sans doute pas ce cas. Une fédération convient
   sans réserve aux films dont on a les droits, libres de droits ou du domaine public. Kino le rappellera au moment de partager, restera sur invitation et ne proposera pas d'annuaire public des catalogues. Un avis
   juridique est nécessaire avant d'ouvrir la fonction à tous.

## Le plan

| Lot | Contenu | Fini quand | État |
|---|---|---|---|
| **0. L'essai** | Deux Kino, une porte, un relais, des mesures | On sait si l'idée tient | **Fait** |
| **1. Se relier** | Signature de chaque Kino, lien pour rejoindre, liste des membres, page Administration › Fédération, porte d'entrée, couper et bloquer. Description publique du langage | Un titre non partagé est refusé, couper agit aussitôt, relecture de sécurité faite | **Fait** |
| **2. Voir** | Base locale, mises à jour partielles, « Chez Sam », filtre « Chez moi seulement », limites d'âge | 100 Kino simulés, sans ralentir l'accueil | **Fait** |
| **3. Regarder** | Lecture par nginx, reprise et « vus » chez soi, limites de lectures et de débit, web, Android et télé | Un film commencé sur le téléphone se reprend sur la télé | **Fait** |
| **4. Réunir** | Un seul exemplaire par film, séries épisode par épisode, choix de la source, découpages différents | Le tableau ci-dessus marche | |
| **5. Sans régler sa box** | Liaison ouverte par le Kino non joignable | Une personne non technicienne rejoint avec un lien, sans autre réglage | |
| **6. En grand** | Plusieurs responsables, journal, lecture directe, reprise sur une autre source, « Déjà disponible » dans Souhaits | 100 Kino dans une fédération, un membre exclu en un clic | |

## Ce qui a été choisi

1. **Les titres des autres sont mêlés aux tiens**, avec une mention sous l'affiche et un filtre, « Chez moi seulement », que Kino retient pour chaque personne.
2. **Les administrateurs voient la fédération ; ils l'ouvrent aux autres compte par compte.** Un compte qui suit des mots interdits ou permis (les « étiquettes » de Jellyfin) ne la voit pas : les autres Kino n'ont pas les
   mêmes mots, et rien ne pourrait être promis.
