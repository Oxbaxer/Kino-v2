<p align="center"><img src="web/icons/icon-192.png" alt="Kino" width="120"></p>

# Kino v2 — votre cinéma à la maison

🇬🇧 [In English](README.en.md) · 🔧 [Guide technique](docs/TECHNIQUE.md), pour les habitués de Docker · 📚 [Toutes les documentations](docs/README.md)

**Kino transforme votre ordinateur en « Netflix personnel » pour vos propres films et séries.**
Vous rangez vos films dans un dossier ; Kino les reconnaît, ajoute les affiches, les résumés, les acteurs, et vous
pouvez les regarder depuis n'importe quel écran de la maison : l'ordinateur, une télé, une tablette, un téléphone.

Cette page vous explique **tout**, depuis le début, sans connaissances en informatique.
Lisez-la dans l'ordre et faites chaque étape l'une après l'autre. Ne sautez rien.

> [!IMPORTANT]
> **Kino v1 est déjà installé sur cet ordinateur ?** Ne suivez pas ce guide : les deux utilisent les mêmes adresses et
> les mêmes noms. Suivez plutôt [Installer Kino v2 à côté de Kino v1](docs/INSTALLATION.md).

⏱️ **Temps nécessaire :** environ 45 minutes la première fois (dont une bonne partie à attendre des téléchargements).

---

## Sommaire

1. [Avant de commencer : les mots à connaître](#1-avant-de-commencer--les-mots-à-connaître)
2. [Ce qu'il vous faut](#2-ce-quil-vous-faut)
3. [Étape 1 — Télécharger Kino](#étape-1--télécharger-kino)
4. [Étape 2 — Installer Docker](#étape-2--installer-docker)
5. [Étape 3 — Ranger vos films](#étape-3--ranger-vos-films)
6. [Étape 4 — Préparer Kino](#étape-4--préparer-kino)
7. [Étape 5 — Démarrer Kino](#étape-5--démarrer-kino)
8. [Étape 6 — Créer votre compte et ajouter vos films](#étape-6--créer-votre-compte-et-ajouter-vos-films)
9. [Étape 7 — Regarder vos films](#étape-7--regarder-vos-films)
10. [Découvrir Kino](#découvrir-kino) (se repérer, journal, films à emporter sans connexion,
    choisir ce que Kino propose)
11. [La vie de tous les jours](#la-vie-de-tous-les-jours) (allumer, éteindre, ajouter des films, sauvegarder, mettre à jour)
12. [Options](#options) (notes IMDb, carte graphique, demandes de films,
    [application Android et Android TV (APK)](#lapplication-android-et-android-tv-apk),
    [accès depuis l'extérieur](#accès-depuis-lextérieur-famille-et-amis),
    [fédération](#relier-votre-kino-à-dautres-la-fédération))
13. [En cas de problème](#en-cas-de-problème)
14. [Le projet Kino](#le-projet-kino)

---

## 1. Avant de commencer : les mots à connaître

Pas de panique : voici les seuls mots un peu techniques de cette page, expliqués simplement.

| Mot | Ce que ça veut dire |
|---|---|
| **Dossier** | Un « classeur » sur votre ordinateur qui contient des fichiers (par exemple *Documents*, *Téléchargements*). |
| **Explorateur de fichiers** | Le programme de Windows qui affiche vos dossiers. On l'ouvre avec l'icône en forme de **dossier jaune** dans la barre des tâches, en bas de l'écran, ou avec les touches **Windows + E**. |
| **Chemin** | L'« adresse » d'un dossier sur l'ordinateur, par exemple `D:\Films`. `C:` ou `D:` est le disque, puis viennent les noms des dossiers, séparés par `\`. |
| **Barre d'adresse** | Dans l'Explorateur, la longue case en haut de la fenêtre qui affiche le chemin du dossier ouvert. |
| **Navigateur** | Le programme qui sert à aller sur Internet : Chrome, Edge, Firefox… |
| **Docker** | Un programme gratuit qui fait tourner Kino sur votre ordinateur. Vous l'installez une fois, puis vous l'oubliez. |
| **PowerShell** | Une fenêtre où l'on tape des commandes (des ordres écrits) au lieu de cliquer. Vous n'aurez qu'à **copier-coller** les commandes de cette page. |
| **Commande** | Une ligne de texte à coller dans PowerShell, puis à valider avec la touche **Entrée**. Sur cette page, les commandes sont dans des cadres gris. |
| **Le fichier `.env`** | Le fichier des réglages de Kino. C'est un simple fichier texte, qu'on modifie avec le Bloc-notes. |
| **`localhost`** | Veut dire « cet ordinateur-ci ». L'adresse `http://localhost:8080` ouvre Kino sur l'ordinateur où il est installé. |
| **Serveur** | L'ordinateur où Kino est installé et où sont vos films. Les autres écrans de la maison s'y connectent. |

### Comment copier-coller une commande

1. Dans un cadre gris de cette page, passez la souris dessus : un petit bouton **📋 (copier)** apparaît à droite.
   Cliquez dessus. (Ou bien sélectionnez le texte à la souris et appuyez sur **Ctrl + C**.)
2. Cliquez dans la fenêtre PowerShell, puis faites **Ctrl + V** (ou un **clic droit**) pour coller.
3. Appuyez sur la touche **Entrée** pour valider.

---

## 2. Ce qu'il vous faut

- ✅ Un **ordinateur sous Windows 10 ou Windows 11**. C'est lui qui sera le « serveur ».
  - Il doit avoir au moins **8 Go de mémoire** (RAM). Pour vérifier : menu Démarrer › **Paramètres** ›
    **Système** › **Informations système**, ligne *Mémoire RAM installée*.
  - Il doit rester **allumé** quand vous voulez regarder un film (depuis lui ou depuis un autre écran).
- ✅ Environ **20 Go d'espace libre** sur le disque `C:` pour les programmes.
- ✅ **Vos films et séries**, sur cet ordinateur ou sur un disque dur branché dessus.
- ✅ Une **connexion Internet** (pour installer, et pour les affiches et résumés).
- ✅ Le **mot de passe de votre session Windows** (Windows peut le demander pendant l'installation de Docker).

> [!NOTE]
> Vous avez un NAS (Synology, QNAP…) plutôt qu'un PC ? Les étapes sont les mêmes, mais Docker s'installe depuis
> le centre de paquets du NAS. Voir [installation/README.md](installation/README.md).

---

## Étape 1 — Télécharger Kino

**Pourquoi :** récupérer les fichiers de Kino sur votre ordinateur.

1. Sur cette page GitHub, remontez tout en haut. Au-dessus de la liste des fichiers, à droite, il y a un bouton
   **vert** marqué **`<> Code`**. Cliquez dessus.
2. Un petit menu s'ouvre. Tout en bas, cliquez sur **Download ZIP**.
3. Un fichier nommé **`Kino-v2-main.zip`** est téléchargé. Il arrive dans votre dossier **Téléchargements**.
   *(Un fichier ZIP est une « boîte » qui contient plusieurs fichiers compressés. Il faut l'ouvrir pour s'en servir.)*
4. Ouvrez l'**Explorateur de fichiers** (**Windows + E**), puis cliquez sur **Téléchargements** dans la colonne
   de gauche.
5. Faites un **clic droit** sur `Kino-v2-main.zip`, puis cliquez sur **Extraire tout…**
6. Une fenêtre s'ouvre avec un chemin dans une case. Effacez ce chemin, tapez **`C:\`** à la place, puis cliquez
   sur **Extraire**.
7. Dans l'Explorateur, cliquez sur **Ce PC** dans la colonne de gauche, puis double-cliquez sur le disque **C:**.
   Vous y trouvez un dossier nommé **`Kino-v2-main`**.
8. Faites un **clic droit** sur `Kino-v2-main` › **Renommer** (sur Windows 11, c'est l'icône en forme de
   « I » dans le menu), tapez **`Kino-v2`** et appuyez sur **Entrée**.

✅ **C'est réussi si :** vous avez un dossier **`C:\Kino-v2`** et, dedans, entre autres, un dossier nommé **`installation`**.

---

## Étape 2 — Installer Docker

**Pourquoi :** Docker est le moteur qui fait tourner Kino. Il est gratuit pour un usage personnel.

1. Ouvrez votre navigateur à l'adresse https://www.docker.com/products/docker-desktop/
2. Cliquez sur le bouton **Download Docker Desktop**, puis sur **Download for Windows – AMD64**.
   *(Choisissez « ARM64 » seulement si votre ordinateur a un processeur « Snapdragon » ; dans le doute,
   c'est AMD64.)*
3. Une fois le fichier téléchargé, ouvrez-le (il s'appelle `Docker Desktop Installer.exe`, dans
   *Téléchargements*). Si Windows demande « Voulez-vous autoriser cette application à apporter des modifications ? »,
   répondez **Oui**.
4. Une fenêtre *Configuration* s'affiche. **Laissez les cases telles qu'elles sont** (en particulier
   **Use WSL 2 instead of Hyper-V**) et cliquez sur **OK**. L'installation prend quelques minutes.
5. À la fin, cliquez sur **Close and restart** (« fermer et redémarrer »). **L'ordinateur redémarre.**
6. Après le redémarrage, Docker Desktop s'ouvre tout seul (sinon : menu Démarrer › tapez **Docker Desktop** ›
   cliquez dessus).
   - Il affiche ses conditions d'utilisation : lisez-les, puis cliquez sur **Accept**.
   - S'il propose de choisir des réglages, gardez ceux recommandés (**Use recommended settings**) et cliquez sur
     **Finish**.
   - S'il vous demande de créer un compte ou de vous connecter : ce n'est **pas nécessaire**. Cliquez sur
     **Skip** ou **Continue without signing in**. S'il pose quelques questions, cliquez aussi sur **Skip**.
   - S'il affiche un message à propos de **WSL** (« WSL needs updating » ou similaire), cliquez sur le bouton
     proposé et laissez faire. Une fenêtre noire peut s'ouvrir quelques instants : c'est normal.
7. Pour que Kino démarre tout seul avec l'ordinateur : dans Docker Desktop, cliquez sur la **roue dentée** ⚙️
   en haut à droite, puis dans **General**, cochez **Start Docker Desktop when you sign in to your computer**, et
   cliquez sur **Apply** (ou **Apply & restart**).

✅ **C'est réussi si :** en bas à gauche de la fenêtre Docker Desktop, vous voyez **Engine running**
(« moteur en marche ») sur fond **vert**.

> [!WARNING]
> Si Docker affiche **« Virtualization support not detected »** (virtualisation non détectée), il faut activer une
> option dans les réglages de démarrage de l'ordinateur (le « BIOS »). C'est la seule manipulation délicate :
> demandez de l'aide à un proche à l'aise avec l'informatique, ou cherchez sur Internet
> « activer la virtualisation » suivi de la marque de votre ordinateur.

Vous pouvez fermer la fenêtre de Docker Desktop : il continue de tourner en arrière-plan (petite **baleine**
🐳 près de l'horloge, en bas à droite de l'écran).

---

## Étape 3 — Ranger vos films

**Pourquoi :** Kino a besoin que les films d'un côté et les séries de l'autre soient dans des dossiers séparés.

**C'est déjà le cas ?** Laissez tout où c'est, même sur plusieurs disques, et passez à l'étape 4 : vous montrerez ces
dossiers à Kino à l'étape 6, en cliquant dessus. Sinon :

1. Choisissez où sera votre **bibliothèque** (le dossier qui contiendra tout). Par exemple sur le disque `D:` si vous en avez un (c'est souvent là
   qu'on garde les gros fichiers), sinon sur `C:`.
2. Dans l'Explorateur, allez sur ce disque, faites un **clic droit dans un espace vide** › **Nouveau** ›
   **Dossier**, et nommez-le **`Bibliotheque`** (sans accent : c'est plus sûr).
3. Ouvrez ce dossier `Bibliotheque` et créez-y **deux dossiers** : **`Film`** et **`serie`**. Avec ces noms, Kino les reconnaît
   tout seul.
4. Déplacez vos films dans `Film` et vos séries dans `serie`, comme ceci :

```
D:\Bibliotheque
├── Film
│   ├── Le Samouraï (1967).mkv
│   └── Les Enfants du paradis (1945)
│       └── Les Enfants du paradis (1945).mkv
└── serie
    └── Kaamelott
        ├── Saison 01
        │   ├── Kaamelott S01E01.mkv
        │   └── Kaamelott S01E02.mkv
        └── Saison 02
            └── ...
```

> [!TIP]
> - **Films :** le titre suivi de l'**année entre parenthèses** aide Kino à trouver le bon film (il existe
>   souvent plusieurs films du même nom).
> - **Séries :** un dossier par série, un dossier par saison (`Saison 01`, `Saison 02`…), et dans le nom de
>   chaque épisode, son code : `S01E02` veut dire *saison 1, épisode 2*.
> - Pas besoin d'être parfait : vous pourrez corriger plus tard un film mal reconnu.

> [!TIP]
> **Plusieurs versions d'un même film** (4K et 1080p, version longue, version du réalisateur…) : mettez-les
> **dans le dossier du film**, chacune nommée comme le dossier, suivie d'un **tiret entouré d'espaces** et du nom
> de la version :
>
> ```
> Film
> └── Blade Runner (1982)
>     ├── Blade Runner (1982) - 4K.mkv
>     ├── Blade Runner (1982) - Director's Cut.mkv
>     └── Blade Runner (1982) - Final Cut.mkv
> ```
>
> Kino montre alors un seul film, et sur sa fiche un choix **Version** (avec l'image, le son et la taille de
> chacune) juste sous le bouton **Lecture**. Votre choix est retenu sur chaque appareil.

✅ **C'est réussi si :** vos films et vos séries sont dans des dossiers séparés.

---

## Étape 4 — Préparer Kino

**Pourquoi :** créer le fichier de réglages de Kino. Une seule commande, rien à écrire dedans.

### 4.1 Ouvrir PowerShell au bon endroit

1. Dans l'Explorateur, ouvrez le dossier **`C:\Kino-v2\installation`** (disque C: › Kino-v2 › installation).
2. Cliquez **une fois** dans la **barre d'adresse** en haut de la fenêtre : le chemin `C:\Kino-v2\installation` s'affiche
   en surbrillance (bleu).
3. Tapez simplement **`powershell`** (le texte en bleu est remplacé), puis appuyez sur **Entrée**.
4. Une fenêtre **bleue ou noire** s'ouvre, avec une ligne qui se termine par `C:\Kino-v2\installation>`. C'est PowerShell,
   déjà placé dans le bon dossier. **Gardez cette fenêtre ouverte** pour la suite.

### 4.2 Créer le fichier de réglages

Copiez cette commande, collez-la dans PowerShell et appuyez sur **Entrée**
(elle fait une copie du modèle de réglages, nommée `.env`) :

```powershell
Copy-Item .env.example .env
```

Rien ne s'affiche : c'est normal, ça veut dire que tout s'est bien passé.

> [!CAUTION]
> Le fichier `.env` reste **sur votre ordinateur**. Ne l'envoyez **jamais** à personne et ne le publiez nulle
> part : plus tard, il pourra contenir des clés personnelles (comme des mots de passe).

✅ **C'est réussi si :** rien ne s'affiche en rouge, et une nouvelle ligne `C:\Kino-v2\installation>` vous attend.

---

## Étape 5 — Démarrer Kino

**Pourquoi :** lancer Kino pour la première fois. Docker va télécharger tout ce dont Kino a besoin.

1. Vérifiez que Docker Desktop est en marche (la baleine 🐳 près de l'horloge, ou **Engine running** dans sa
   fenêtre).
2. Dans PowerShell (la fenêtre qui se termine par `C:\Kino-v2\installation>`), copiez-collez cette commande et appuyez
   sur **Entrée** :

   ```powershell
   docker compose up -d
   ```

3. **Patientez.** La première fois, Docker télécharge environ 1 Go : cela peut prendre de 2 à 15 minutes selon
   votre connexion. Des lignes défilent, avec des barres de progression : c'est normal.
4. C'est terminé quand PowerShell affiche de nouveau une ligne qui se termine par `C:\Kino-v2\installation>` et que les
   dernières lignes indiquent **Started** ou **Running** (« démarré »).

✅ **C'est réussi si :** dans Docker Desktop, rubrique **Containers** (à gauche), vous voyez **kino-v2-serveur** avec
des points **verts**.

> [!NOTE]
> Si PowerShell répond que **« docker » n'est pas reconnu**, Docker Desktop n'est pas encore lancé ou l'ordinateur
> n'a pas redémarré après son installation. Lancez Docker Desktop, attendez **Engine running**, fermez PowerShell,
> rouvrez-le (étape 4.1) et recommencez.

---

## Étape 6 — Créer votre compte et ajouter vos films

**Pourquoi :** la première fois, Kino vous demande de créer le compte principal (l'« administrateur ») et de lui
montrer où sont vos films. Cela ne se fait **qu'une seule fois**.

> [!IMPORTANT]
> Faites cette étape **en entier, d'une traite**. N'éteignez pas l'ordinateur et ne fermez pas Docker avant
> d'avoir vu l'écran **« C'est prêt ! »**.

1. Ouvrez votre navigateur et tapez dans la barre d'adresse (tout en haut) : **`http://localhost:8080`**,
   puis **Entrée**. L'écran **« Bienvenue dans Kino »** s'affiche (si « Kino démarre »
   apparaît d'abord, patientez : la page continue toute seule). Cliquez sur **Commencer**.
2. **Ton compte :** choisissez un **nom** (par exemple votre prénom) et un **mot de passe** (au moins 4 caractères,
   tapé deux fois). **Notez-les bien** : c'est le compte principal, qui peut tout régler. Cliquez sur **Continuer**.
3. **Où sont tes films ?** Kino vous les demandera juste après. Cliquez sur **Continuer**.
4. **On installe :** Kino règle tout en français et crée votre compte. Si une étape échoue, cliquez sur
   **Réessayer** : ce qui est déjà fait n'est pas refait.
5. **C'est prêt !** Vous êtes connecté. Cliquez sur **Choisir mes films**, puis sur **Choisir un dossier**.
6. Une fenêtre montre les disques de l'ordinateur. Ouvrez le bon disque, puis le dossier où sont vos films (par exemple
   `D:` › `Bibliotheque`), et cliquez sur **Choisir ce dossier**.
7. Dites ce qu'il contient : **Films** ou **Séries**. S'il contient un dossier `Film` et un dossier `serie`, Kino les a déjà
   reconnus. La **Catégorie** (Animés, Documentaires, Dessins animés, ou la vôtre avec **Autre…**) donne à ces titres leur propre
   filtre dans les pages Films et Séries ; laissez **Ordinaire** pour les autres (le bouton
   **Changer la catégorie** permet de revenir dessus plus tard). Cliquez sur **Ajouter à Kino** : il redémarre (environ une minute) et range vos titres.
8. Un autre disque ou un autre dossier ? Recommencez avec **Choisir un dossier**. Sinon, cliquez sur **Accueil**, en haut.

> [!NOTE]
> - Kino ne fait que **lire** ces dossiers : il ne peut ni modifier ni supprimer vos fichiers.
> - Les dossiers de Windows, les dossiers cachés et le disque `C:` tout entier ne peuvent pas être choisis : c'est voulu.
> - Les dossiers d'un autre ordinateur ou d'un NAS (lecteurs réseau) n'apparaissent pas dans cette fenêtre.

Kino commence alors à analyser vos films **en arrière-plan** : il cherche les affiches, résumés, acteurs… Cela
prend de quelques minutes à une heure pour une grosse collection. Vous pouvez déjà passer à l'étape suivante.

✅ **C'est réussi si :** votre dossier apparaît sous **Dossiers que Kino voit**, et vos films arrivent peu à peu sur l'accueil.

---

## Étape 7 — Regarder vos films

### Sur l'ordinateur où Kino est installé

1. Ouvrez votre navigateur à l'adresse **`http://localhost:8080`**
2. Connectez-vous avec le **nom d'utilisateur** et le **mot de passe** de l'étape 6.
3. 🎬 Bienvenue dans Kino ! Vos films apparaissent au fur et à mesure de l'analyse.

> [!TIP]
> Ajoutez cette page à vos **favoris** (l'étoile ☆ dans la barre d'adresse) pour la retrouver facilement.

### Sur un autre écran de la maison (télé, tablette, téléphone, autre ordinateur)

Les autres écrans doivent être connectés à **la même box Internet** (le même Wi-Fi) que l'ordinateur de Kino.

1. **Trouvez l'adresse de l'ordinateur de Kino sur votre réseau.** Dans PowerShell, tapez :

   ```powershell
   ipconfig
   ```

   Repérez la ligne **Adresse IPv4** : c'est une suite de 4 nombres, par exemple **`192.168.1.20`**.
   *(S'il y a plusieurs blocs, prenez celui intitulé « Wi-Fi » ou « Ethernet ».)*
2. Sur l'autre écran, ouvrez le navigateur et tapez : **`http://192.168.1.20:8080`**, en remplaçant
   `192.168.1.20` par **votre** adresse, et sans oublier **`:8080`** à la fin.
3. Connectez-vous. Ajoutez la page aux favoris.
4. La première fois, l'ordinateur de Kino peut afficher une fenêtre du **pare-feu Windows** demandant s'il faut
   autoriser Docker sur les **réseaux privés** : cliquez sur **Autoriser**.

### Donner un compte à chaque membre de la famille

Chacun peut avoir son propre compte, avec ses films vus, sa liste d'envies et ses réglages.
Dans Kino : **Administration** › **Utilisateurs** › **Ajouter un utilisateur**.

> [!NOTE]
> **Où est l'Administration ?** C'est le **bouclier**, en haut à droite, visible seulement pour les administrateurs.
> Cliquez dessus, puis sur **Toutes les rubriques** pour choisir la page. Partout dans ce guide,
> « **Administration** › **Utilisateurs** » veut dire : le bouclier, **Toutes les rubriques**, puis **Utilisateurs**.

Plus simple encore : **Administration** › **Utilisateurs** › **Inviter quelqu'un**. Choisissez ce que la personne
pourra faire, puis envoyez-lui le lien par message : elle choisit elle-même son nom et son mot de passe. Un lien ne
sert qu'une fois, pendant 7 jours.

---

## Découvrir Kino

### Se repérer

- **En haut, au centre :** **Accueil**, **Films**, **Séries**, **Ma liste** et **Souhaits**.
- **En haut, à droite :** la **loupe** (recherche, aussi avec **Ctrl + K**), la **cloche** (ce qui est nouveau), le
  **soleil** (l'ambiance : verre plus ou moins transparent, animations, grand texte, contraste, mode **Télé**), le
  **bouclier** (administrateurs seulement) et votre **avatar** (changer de profil, préférences, se déconnecter).
- **Mes préférences** (par l'avatar) : la langue du son, les sous-titres et leur allure, l'ordre des rangées de l'accueil.
- **Dans le lecteur :** **N** et **P** pour l'épisode suivant ou précédent, **C** pour les sous-titres, **G** et **H**
  pour les avancer ou les retarder, **I** pour **réduire** le film dans un coin et continuer à parcourir Kino.
- **Sur la fiche d'un film :** la version à lire, les notes, la distribution, la
  carte des liens avec le reste de votre collection, et **Regarder ensemble** pour voir le film à plusieurs, chacun
  chez soi.

**Langue :** Kino suit la langue de l'appareil, en français ou en anglais. Pour en choisir une vous-même :
**Mes préférences** › **Langue**. Chaque appareil garde son choix. Les résumés et les genres des films, eux, viennent du
serveur et gardent sa langue.

### Le journal de visionnage

Le **Journal** (dans **Ma liste**) garde les films que vous avez vus, mois par mois, avec vos chiffres de l'année.

- **Tout seul :** un film regardé jusqu'au bout s'ajoute au journal.
- **À la main :** pour un film vu ailleurs, ouvrez sa fiche et appuyez sur **Vu**. Dans le journal, vous pouvez
  ensuite lui donner des étoiles, écrire un mot et changer la date ou l'endroit.

Chaque membre de la famille a son propre journal, rangé sur le serveur : il le retrouve sur tous ses écrans.

### Emporter des films sans connexion (train, avion)

Sur un téléphone, une tablette ou un ordinateur portable, vous pouvez **garder un film** pour le regarder là où il
n'y a pas d'Internet.

1. Sur la fiche d'un film, appuyez sur la **flèche vers le bas**. Pour une série, vous pouvez prendre un épisode ou
   toute la saison.
2. Choisissez la **qualité** (avec sa taille), la langue et les sous-titres, puis lancez.
3. **Dans l'application Android**, le téléphone s'en charge tout seul, même écran éteint. **Dans un navigateur**,
   gardez Kino ouvert jusqu'à la fin.
4. Vos films gardés sont dans **Ma liste** › **Téléchargés**. Sans connexion, Kino s'ouvre quand même et les propose.

> [!IMPORTANT]
> Les navigateurs ne gardent des films **qu'avec l'adresse sécurisée** de Kino (`https://…`, voir
> [Accès depuis l'extérieur](#accès-depuis-lextérieur-famille-et-amis)). Avec l'adresse de la maison
> (`http://192.168…:8080`), ce n'est pas possible. L'application Android, elle, y arrive toujours ; mais pour ouvrir
> Kino **sans aucune connexion**, réglez aussi l'application sur l'adresse `https://…`.

### Choisir ce que Kino propose (pour le propriétaire)

Vous trouvez qu'il y a trop de choses ? Dans **Administration** › **Fonctionnalités**, chaque fonction a son
interrupteur : Ce soir, Sagas, Carte des liens, Journal, Souhaits et demandes, Notes des critiques,
Téléchargements, Séance commune, Diffuser sur la télé, Écran de veille. Quelques réglages en plus :

- **Journal** : ajouter ou non tout seul les films vus jusqu'au bout ;
- **Téléchargements** : la qualité la plus haute permise (une qualité plus basse prend moins de place et fait moins
  travailler l'ordinateur de Kino).

Ce que vous coupez disparaît pour tout le monde, des menus comme des fiches ; **rien n'est effacé**, tout revient
quand vous le rallumez. Pour une seule personne, **Administration** › **Utilisateurs** › son compte ›
**Permissions** : décochez **Télécharger** ou réglez la **séance commune**.

---

## La vie de tous les jours

### Allumer et éteindre

- **Rien à faire :** si vous avez coché le démarrage automatique à l'étape 2, Kino démarre tout seul avec
  l'ordinateur (attendez une minute après l'allumage).
- **Arrêter Kino** (rarement utile) : ouvrez PowerShell dans `C:\Kino-v2\installation` (étape 4.1) et tapez
  `docker compose down`. Pour le relancer : `docker compose up -d`. **Rien n'est perdu** : vos comptes et vos
  réglages sont conservés.

### Ajouter des films

Déposez simplement les nouveaux fichiers dans vos dossiers de films ou de séries. Kino les trouve tout seul. Pour aller plus vite :
**Administration** › **Médiathèques** › **Analyser toutes les médiathèques**.

### Ajouter un dossier ou un disque

**Administration** › **Médiathèques** › **Ajouter un dossier de cet ordinateur** › **Choisir un dossier**. Ses films rejoignent
ceux que vous avez déjà. Kino redémarre pour le voir : faites-le quand personne ne regarde un film. Au même endroit,
**Retirer** enlève un dossier de Kino, sans toucher à vos fichiers.

### Changer de disque

Un nouveau disque dur, plus grand ? Kino y met tout lui-même : **Administration** › **Médiathèques** › **Changer de disque**.

1. À côté du **Dossier principal de Kino** (ou d'un de vos dossiers, ou des **Téléchargements**), cliquez sur **Changer de disque**.
2. Ouvrez le nouveau disque (`D:` par exemple), puis choisissez-le. Kino y crée un dossier du même nom : rien d'autre n'est touché.
3. Cliquez sur **Copier**. Comptez plusieurs heures pour une grande collection. Vous pouvez fermer la page et regarder vos films pendant
   ce temps. Laissez l'ordinateur allumé ; s'il s'éteint, revenez sur la page et cliquez sur **Reprendre**.
4. À la fin, Kino vérifie, redémarre et utilise le nouveau disque. Vos médiathèques et ce que chacun a vu ne changent pas.
5. Lancez un film ou deux, puis cliquez sur **Effacer l'ancienne copie** pour libérer l'ancien disque. Tant que vous ne le faites pas,
   vos fichiers d'origine y restent.

Chaque dossier peut aussi aller seul sur son disque : les films sur l'un, les séries sur l'autre. Cliquez sur **Changer de disque** à côté du
dossier voulu. Si vous avez déjà un dossier « Film » à vous sur ce disque, Kino n'y touche pas et crée « Film (Kino) ».

Un disque externe a été débranché ? Rebranchez-le, puis redémarrez l'ordinateur de Kino pour qu'il le retrouve.

### Vérifier que tout va bien

**Administration** › **État du serveur** vérifie tout d'un coup : le serveur, les bibliothèques, la place sur
les disques, les tâches, la dernière sauvegarde, les clés, les notes, les téléchargements (Radarr, Sonarr, VPN) et l'accès à distance.
Chaque ligne dit **OK**, **À regarder** ou **Problème**, en une phrase, avec un lien vers la page qui corrige.
Rien n'est modifié depuis cette page : c'est un bon premier réflexe quand quelque chose ne marche pas.

Inutile d'y penser : Kino refait ces vérifications toutes les 30 minutes pendant qu'un administrateur l'utilise.
Quand il trouve **quelque chose de nouveau**, un petit point s'allume sur le bouton **Administration** (le
bouclier, en haut à droite) : **orange** pour un point à regarder, **rouge** pour un problème. Il s'éteint dès que
vous ouvrez **État du serveur**, et ne revient que si un nouveau point apparaît.

**La place sur le disque se gère toute seule.** Quand un film doit être converti pendant qu'on le regarde, Kino
écrit des fichiers temporaires. Il les efface dès qu'on arrête et, si un appareil s'est mis en veille sans
prévenir, **2 heures plus tard** au plus tard. Même avec beaucoup de comptes, ces fichiers ne s'accumulent pas.

### Faire une sauvegarde

**Administration** › **Sauvegarde** › **Sauvegarder maintenant** copie vos comptes, vos réglages, ce que chacun a
vu et le journal (une minute environ). Vos films ne sont pas copiés : ils restent où ils sont. Faites-en une
**avant chaque mise à jour**, et de temps en temps : **État du serveur** vous le rappelle quand il n'y en a aucune
ou que la dernière date de plus d'un mois.

Si quelque chose tourne mal, choisissez une sauvegarde dans la liste et cliquez sur **Revenir à cette
sauvegarde** : le serveur redémarre (quelques minutes) et revient à cet état. Tout ce qui a changé depuis est
perdu, pour tout le monde.

**Sans y penser :** sur la même page, la carte **Sauvegarde automatique** fait une sauvegarde toute seule, la
nuit, **chaque nuit**, **chaque semaine** ou **chaque mois**, et ne garde que les plus récentes (par exemple les
4 dernières). Elle est allumée dès l'installation, une fois par semaine ; si votre Kino est plus ancien, allumez
**Sauvegarder automatiquement**, choisissez, puis **Enregistrer**. Si l'ordinateur était éteint la nuit prévue, la sauvegarde se fait
peu après son allumage. Les sauvegardes que vous faites vous-même ne sont jamais effacées. Si une sauvegarde
automatique échoue, **État du serveur** vous le signale.

**Une copie sur un autre disque :** les sauvegardes sont sur le même disque que Kino, et disparaîtraient avec lui. Sur la
même page, dans **Garder une copie ailleurs**, cliquez sur **Choisir un dossier** et prenez-en un sur un autre disque
(un disque externe, par exemple). Kino y crée le dossier « Kino-Sauvegardes » et y copie chaque sauvegarde tout seul. Si
le disque n'est plus branché, **État du serveur** vous le dit.

**Tout remettre dans un Kino neuf :** choisissez le même dossier sur la page **Sauvegarde** du nouveau Kino. Vos anciennes
sauvegardes apparaissent : cliquez sur **Reprendre**, puis sur **Revenir à cette sauvegarde**.

### Passer Kino sur un autre appareil (un NAS, un nouveau PC)

Vos comptes, vos réglages, vos médiathèques, ce que chacun a vu et les favoris vous suivent. Vos films, eux, se copient à
part, comme n'importe quels fichiers.

1. **Sur l'ancien Kino :** **Administration** › **Sauvegarde**, choisissez un dossier dans **Garder une copie ailleurs**, puis
   **Sauvegarder maintenant**. Copiez ensuite sur le nouvel appareil le dossier « Kino-Sauvegardes » et vos films. Ils peuvent
   être rangés autrement qu'avant ; à l'intérieur de chaque dossier de films, gardez les mêmes sous-dossiers.
2. **Sur le nouvel appareil :** installez Kino comme la première fois, avec un compte provisoire et sans ajouter de dossier.
3. Dans **Administration** › **Sauvegarde**, choisissez le dossier **qui contient** « Kino-Sauvegardes », cliquez sur
   **Reprendre**, puis sur **Revenir à cette sauvegarde**. Rechargez, et connectez-vous avec votre compte **d'avant**.
4. Kino vérifie tout et répare ce qui dépendait de l'ancien appareil. Cliquez sur **Retrouver mes dossiers** : pour chacun,
   Kino rappelle quelques titres qu'il contenait, et vous lui montrez où il est maintenant.

Les demandes, les téléchargements, l'accès depuis l'extérieur et vos clés (TMDb, OMDb) ne sont pas dans la sauvegarde :
activez-les de nouveau dans **Options** et **Clés et services**. N'effacez l'ancien Kino qu'une fois le nouveau vérifié.

> [!TIP]
> Les clés de la page **Clés et services** ne sont pas sauvegardées : gardez-les de votre côté.

### Mettre Kino à jour

**Avant de commencer**, faites une sauvegarde (ci-dessus).

**Administration** › **Mise à jour** vous dit si une nouvelle version est sortie et ce qu'elle apporte. Pour
cela, Kino lit le numéro de la dernière version sur GitHub, au plus toutes les six heures ; rien d'autre n'est
envoyé.

**En un clic** : sur cette même page, cliquez sur **Mettre à jour maintenant**. Kino télécharge la nouvelle
version, la met à la place de l'ancienne et redémarre (il est indisponible quelques minutes). Vos comptes,
réglages, clés et votre fichier `.env` sont conservés. La page suit chaque étape et se recharge à la fin.

> Pour que Kino puisse se relancer lui-même, le petit service `kino-updater` a accès à Docker. Il ne sert qu'à ce que
> vous demandez dans l'administration (mises à jour, options, dossiers, changement de disque), et seul un administrateur
> peut s'en servir.

**Versions** : chaque version de Kino porte un numéro daté (par exemple `2026.12.22.1`). La page montre celle
installée sur votre serveur et la dernière publiée ; toutes sont listées dans les
[versions publiées](https://github.com/Oxbaxer/Kino-v2/releases), chacune avec ce qu'elle apporte et son fichier ZIP.

**Les programmes installés avec Kino** (qBittorrent, Prowlarr, Radarr, Sonarr, le VPN, Caddy…) passent à leur
dernière version à chaque mise à jour de Kino. Si Kino n'a pas changé depuis longtemps, **Mettre à jour les
programmes** (même page) va les chercher sans toucher à Kino. Le serveur Kino, lui, ne change de version
qu'avec Kino.

**Un programme à la fois** : **Administration › Programmes** montre la version de chacun, indique s'il en existe
une plus récente et son numéro (Kino vérifie toutes les 12 heures, sans rien télécharger) et le met à jour seul.
Avant chaque changement, Kino garde de côté la version d'avant et ses réglages (les 3 dernières) : si un programme
pose problème après une mise à jour, **Revenir à celle-ci** le remet comme avant.

**Revenir en arrière** : si une nouvelle version vous pose problème, **Revenir à une version précédente** (même
page) réinstalle une version publiée plus tôt, de la même façon. **Mettre à jour maintenant** ramène ensuite à la
dernière. Faites une sauvegarde avant.

**À la main** (une seule fois si votre Kino est plus ancien que le bouton, ou si le bouton ne marche pas) :

1. Retéléchargez le ZIP depuis cette page (étape 1, points 1 à 3) et extrayez-le dans `C:\` (points 4 à 6).
2. Ouvrez le nouveau dossier `C:\Kino-v2-main`, sélectionnez tout (**Ctrl + A**), copiez (**Ctrl + C**), ouvrez
   `C:\Kino-v2` et collez (**Ctrl + V**). Quand Windows demande quoi faire, choisissez
   **Remplacer les fichiers dans la destination**.
   *(Votre fichier `.env` n'est pas touché : il n'existe pas dans le ZIP.)*
3. Supprimez le dossier `C:\Kino-v2-main`, devenu inutile.
4. Ouvrez PowerShell dans `C:\Kino-v2\installation` (étape 4.1) et tapez ces trois commandes, **l'une après l'autre** :

   ```powershell
   docker compose pull
   ```

   ```powershell
   docker compose up -d
   ```

   ```powershell
   docker compose restart kino-web
   ```

   *(La dernière relance seulement l'interface, pour qu'elle prenne ses nouveaux réglages : quelques secondes.)*

Vos comptes, vos films vus et vos réglages sont conservés.

---

## Options

Tout ce qui suit est **facultatif**. Kino fonctionne très bien sans. Revenez-y quand l'installation de base marche.

### Les clés, depuis Kino (page « Clés et services »)

Certaines options ont besoin d'une **clé** : un long code secret qui leur permet de parler à un service en ligne.
Inutile d'ouvrir un fichier : tout se règle dans Kino, dans **Administration** › **Clés et services**.

- **Ajouter** : collez la clé, Kino l'essaie aussitôt, puis l'enregistre. Elle sert **tout de suite**, sans rien
  redémarrer, et n'est **plus jamais réaffichée** (elle reste sur votre serveur).
- **Tester** : vérifie à tout moment qu'une clé fonctionne encore.
- **La clé du serveur Kino** (nécessaire pour les notes et les demandes) : cliquez simplement sur
  **Créer automatiquement**.

*Si vous aviez déjà mis vos clés dans le fichier `.env`, elles continuent de marcher : la page l'indique
(« Dans le fichier .env »). Une clé ajoutée dans Kino passe avant celle du `.env`.*

### Les notes IMDb et Rotten Tomatoes

Pour afficher les notes des sites IMDb et Rotten Tomatoes sur chaque film.

1. Allez sur https://www.omdbapi.com/apikey.aspx, choisissez **FREE**, remplissez votre e-mail et validez.
   Ouvrez l'e-mail reçu et cliquez sur le lien d'activation : l'e-mail contient aussi votre clé.
2. Dans Kino, **Administration** › **Clés et services** : sous **Notes IMDb (OMDb)**, cliquez sur **Ajouter** et
   collez la clé. Sous **Clé du serveur Kino**, cliquez sur **Créer automatiquement**.
3. *Facultatif, pour le score Rotten Tomatoes :* créez un compte sur https://mdblist.com, puis allez dans
   **Preferences** › **API**, créez une clé et ajoutez-la sous **Rotten Tomatoes (MDBList)**.

Les notes arrivent petit à petit (environ 900 titres par jour). Le suivi est dans **Administration** › **Notes**.

### Une carte graphique NVIDIA

Si votre ordinateur a une carte graphique **NVIDIA** (GeForce, RTX…), elle rend la lecture bien plus fluide quand
un film doit être converti pour l'écran qui le regarde (films 4K, HDR…).

Dans Kino, **Administration** › **Options** › **Utiliser la carte NVIDIA**. Kino redémarre (une minute environ) et règle la
conversion tout seul. Si la carte ne peut pas servir, il le dit et remet tout comme avant.

### La puce graphique d'un processeur Intel (NAS, petit PC)

Beaucoup de NAS et de petits PC n'ont pas de carte graphique, mais leur processeur **Intel** contient une puce qui sait
convertir les films. Sans elle, un film 4K à convertir risque de saccader sur ce genre d'appareil.

Dans Kino, **Administration** › **Options** › **Utiliser la puce Intel**. Kino l'essaie d'abord sur une petite vidéo : si elle
marche, il redémarre (une minute environ) et règle la conversion tout seul ; sinon, il le dit et ne change rien.

> - Elle ne peut pas servir avec Docker sur **Windows** ou **Mac**, seulement sur un NAS ou un ordinateur sous Linux.
> - Certains NAS ont une puce Intel mais **ne la laissent pas utiliser** : renseignez-vous sur le modèle exact avant l'achat.

### Passer le générique, sur toutes vos séries

Kino propose « Passer le générique » quand le fichier indique ses chapitres. Beaucoup ne le font pas. Dans
**Administration** › **Options** › **Passer le générique partout**, cliquez sur **Repérer les génériques** : votre serveur
compare le son des épisodes d'une même saison pour trouver le générique. Il redémarre une fois, puis la première
recherche peut durer plusieurs heures avec une grande collection. Les nouveaux épisodes sont ensuite traités chaque nuit.

Cela ajoute à votre serveur une extension libre, [Intro Skipper](https://github.com/intro-skipper/intro-skipper). Tout se
passe chez vous, et **Désactiver** la retire.

### Les demandes de films et de séries

Avec cette option, vous et vos proches pouvez **chercher un film ou une série qui n'est pas dans votre
bibliothèque** et cliquer sur **Demander le téléchargement**. Vous (l'administrateur) recevez la demande, choisissez
une source et validez : le téléchargement se fait **tout seul**, puis le titre apparaît dans Kino, rangé au bon
endroit.

> [!WARNING]
> ⚖️ Ne téléchargez **que ce que vous avez le droit de télécharger**. Vous en êtes seul responsable.

**Il vous faut en plus :**
- un abonnement **NordVPN** (payant). Un VPN fait passer votre connexion par un intermédiaire : avec Kino, **tous**
  les téléchargements passent par lui, et si le VPN est coupé, plus rien ne se télécharge ;
- un compte **TMDb** (gratuit) : c'est la grande base de données de films qui permet de chercher des titres ;
- la **clé du serveur Kino** (voir « Les clés, depuis Kino » plus haut).

#### a) Obtenir la clé TMDb

1. Créez un compte sur https://www.themoviedb.org (bouton **Rejoindre TMDB**), puis confirmez votre e-mail.
2. Connecté, allez sur https://www.themoviedb.org/settings/api et cliquez sur **Créer** (ou *Create*), puis
   **Developer**. Acceptez les conditions.
3. Remplissez le formulaire : type d'utilisation **Personnel**, nom de l'application **Kino**, adresse du site
   **`http://localhost`**, et un court résumé (« Mon serveur de films personnel »). Validez.
4. La page affiche deux codes. Copiez la **Clé d'API** (*API Key*), **la plus courte** des deux.

#### b) Obtenir le jeton de votre VPN (NordVPN)

1. Connectez-vous sur https://my.nordaccount.com, cliquez sur **NordVPN**, puis sur
   **Configurer NordVPN manuellement** (*Set up NordVPN manually*). NordVPN peut vous envoyer un code par e-mail
   pour confirmer.
2. Cliquez sur **Générer un nouveau jeton** (*Generate new token*), choisissez qu'il n'expire pas, et **copiez le jeton**
   (un long code).

*Proton VPN, Mullvad et Surfshark fonctionnent aussi : sur leur site, créez une configuration **WireGuard**, et gardez-la
ouverte. Kino vous demandera sa clé privée, et son adresse pour Mullvad et Surfshark.*

#### c) Activer les téléchargements dans Kino

Dans Kino, **Administration** › **Options** › **Activer les téléchargements** :

1. **Où ranger les titres téléchargés** : cliquez sur **Choisir un dossier**. Prenez un dossier nouveau et vide (par exemple
   `D:\Kino`), ou celui qui contient déjà vos dossiers `Film` et `serie`. Kino a le droit d'y écrire.
2. **Où garder les téléchargements en cours et partagés** : laissez tel quel, ou choisissez un autre disque.
3. **Ton VPN** : choisissez votre VPN et un pays, puis collez le jeton (ou la clé).
4. **La recherche de titres** : collez la **clé TMDb**.
5. Cliquez sur **Activer** et gardez la page ouverte.

Kino télécharge les programmes (quelques minutes la première fois), **essaie le VPN**, puis règle et relie tout **tout seul**.
Si le VPN ne se connecte pas, il le dit et remet tout comme avant. Pour votre information :
- les fichiers arrivent d'abord dans le dossier des téléchargements, puis sont rangés automatiquement dans `Film`, ou dans
  `serie\<nom de la série>\Saison 01`… Si vous ne choisissez rien, c'est `Telechargements`, dans le dossier principal : rien n'y
  prend de place en double. Vous pouvez le mettre **sur un autre disque** (**Administration** › **Options** › **Changer le VPN ou les
  dossiers**, ou **Médiathèques** › **Changer de disque**) : Kino y copie ce qui est en cours, mais un titre occupe alors deux fois sa place tant qu'il est partagé ;
- un téléchargement terminé reste partagé avec les autres pendant **2 jours**, puis il est arrêté et nettoyé
  automatiquement. Le film, lui, reste dans votre bibliothèque. Cette durée se change dans **Administration** ›
  **Téléchargements** (de 1 jour à sans limite).

**Vos films sont sur un disque dur classique ?** Plusieurs téléchargements à la fois le ralentissent beaucoup. Dans **Administration** ›
**Téléchargements**, **Télécharger d'abord sur un disque rapide** met les fichiers en cours sur un SSD, puis Kino les range à leur place une fois
terminés. Il y laisse toujours au moins 20 Go libres : un téléchargement trop gros va directement à sa place habituelle.

La même page permet ensuite de **changer de VPN**, ou de **désactiver** les téléchargements (vos films et vos réglages restent).

#### d) Ajouter des sites de recherche

Kino cherche les films sur des sites que **vous** choisissez.

1. Dans Kino, allez dans **Administration** › **Sources**.
2. Dans « Ajouter une source », tapez le nom du site, puis cliquez sur **Ajouter**.
3. Remplissez ce que le site demande (votre clé ou votre compte sur ce site, s'il en faut un ; un lien mène à la
   page du site où les trouver), puis **Ajouter la source**. Kino essaie le site avant de l'ajouter.
   Recommencez pour chaque site.

C'est tout : Kino transmet ces sites au reste tout seul. Sur la même page, vous voyez si chaque site fonctionne, et
vous pouvez l'essayer, le désactiver un moment ou le retirer.

*Les rares sites qui demandent de recopier une image pour se connecter s'ajoutent dans le programme Prowlarr :
sur l'ordinateur de Kino, ouvrez **`http://localhost:9696`**, puis **Indexers** › **Add Indexer**.*

#### e) Utiliser les demandes

- **Tout le monde :** ouvrez **Souhaits** : le catalogue (plateformes, tendances, genres) et une recherche hors de
  votre bibliothèque. Ouvrez un titre et cliquez sur **Demander** ; pour une série, vous pouvez choisir les saisons.
  **Mes demandes**, au même endroit, montre où en est chaque demande, et la **cloche** prévient quand le titre est
  là. S'il manque quelque chose, redemandez-le. Pour une série que vous avez déjà, sa fiche propose
  **Demander d'autres épisodes**.
- **L'administrateur :** un **chiffre** apparaît sur le bouclier quand une demande attend. Allez dans
  **Administration** › **Demandes** et ouvrez la demande : Kino propose les sources trouvées, **la meilleure en
  premier**, avec la langue (VF, VOSTFR…) et la qualité expliquées en français. Choisissez-en une et validez,
  ou refusez avec un petit mot pour la personne.
- **Téléchargements :** **Administration** › **Téléchargements** montre ce qui se télécharge (progression, vitesse,
  temps restant) et les films terminés encore partagés, une ligne chacun. Cochez une ou plusieurs lignes pour **Pause**,
  **Reprendre** ou **Retirer**, et cliquez sur une ligne pour voir son détail.
  **Retirer** arrête le téléchargement pour de bon et efface ce qui était déjà téléchargé ; rien n'est relancé à
  sa place, et la demande revient « à valider » pour choisir une autre source ou la refuser.
- **Aller moins vite :** sur la même page, **Réduire le débit** demande les vitesses de réception et d'envoi à ne pas dépasser,
  en Mo ou en Ko par seconde. Pratique quand quelqu'un regarde un film. Le même bouton revient ensuite à la vitesse normale.
- **Mal rangé ?** Sur la fiche d'un film ou d'une série, un administrateur peut cliquer sur **Changer de catalogue** : Kino déplace
  les fichiers au bon endroit.
- **Ranger dans vos propres dossiers :** ouvrez **Administration** › **Médiathèques** › **Ajouter un dossier de cet ordinateur**,
  puis cliquez sur **Autoriser** sous « Ranger les téléchargements dans tes dossiers ». Au moment de valider une demande, **Ranger dans**
  propose alors vos dossiers, et Kino garde votre choix pour les suivantes. Tant qu'un téléchargement est partagé, il occupe
  deux fois sa place.
- **Catégories :** dans **Administration** › **Catégories**, vous pouvez créer vos propres rayons, par exemple
  « Manga » pour l'animation japonaise. Kino crée lui-même les dossiers et les médiathèques, et y range les titres
  qui correspondent.

### L'application Android et Android TV (APK)

Kino dispose d'une **application Android unique** pour **téléphones et tablettes Android** ainsi que pour les **télés
Android TV / Google TV** (Sony, Philips, TCL, Chromecast avec Google TV, Nvidia Shield…). Elle s'adapte
automatiquement à l'écran (interface tactile sur téléphone/tablette, plein écran piloté à la télécommande sur TV) et
intègre :

- **Le lecteur natif ExoPlayer** habillé au style cinéma Kino : lecture fluide matérielle des fichiers MKV, 4K, HDR,
  audio natif, navigation par chapitres, sous-titres personnalisés (style, taille, position) et synchronisation 24p sur
  TV.
- **La diffusion sur la télé (depuis un téléphone)** : **Cast+** (envoi direct vers l'application Kino TV en qualité
  originale 4K/HDR/MKV avec télécommande) et **Cast classique** (Chromecast sur le réseau Wi-Fi).
- **La mise à jour en un clic dans l'application** : dès qu'une nouvelle version de l'APK est prête sur votre serveur,
  l'application vous propose un bouton **Mettre à jour** (ou dans **Mes préférences**, carte **Application Kino**).

Elle n'est pas sur le Play Store : on la télécharge depuis GitHub, puis on l'installe. C'est le même fichier pour le téléphone
et pour la télé.

**1. L'adresse de l'application :**

**`https://github.com/Oxbaxer/Kino-v2/releases/latest/download/kino-android.apk`**

*(Après un clic sur **Administration** › **Mise à jour** › **Mettre à jour maintenant**, votre Kino la propose aussi lui-même, dans **Mes
préférences** et à l'adresse `http://192.168.1.20:8080/tv/kino-tv.apk`, avec **votre** adresse Kino : voir l'étape 7.)*

**2. L'installer.**

- **Sur téléphone ou tablette Android :** ouvrez cette adresse dans Chrome sur votre téléphone, téléchargez le fichier puis
  appuyez dessus pour l'installer (autorisez Chrome à installer des applications si Android le demande).
- **Sur Android TV / Google TV :**
  1. Sur la télé, ouvrez le **Play Store** et installez l'application gratuite **Downloader** (de AFTVnews).
  2. Autorisez-la à installer des applications : **Paramètres** › **Applications** › **Sécurité et restrictions**
     › **Sources inconnues** › activez **Downloader**. *(Le chemin varie un peu selon les télés : cherchez
     « Sources inconnues » ou « Installer des applis inconnues ».)*
  3. Ouvrez **Downloader**, tapez l'adresse de l'application, validez, puis choisissez
     **Installer**. Une fois installée, Downloader propose de supprimer le fichier : acceptez.

*(Pour la fabriquer vous-même : [android-tv/README.md](android-tv/README.md).)*

**3. L'utiliser et la mettre à jour.** Ouvrez **Kino** depuis l'écran d'accueil. La première fois, tapez l'adresse de
votre serveur (par exemple `192.168.1.20:8080` ou votre adresse `https://…`), puis connectez-vous avec votre compte
Kino.

- **Sur la télé :** **Flèches** pour se déplacer ; **OK** pour ouvrir/lancer ; **Retour** pour revenir en arrière ;
  touches **lecture / pause** pendant le film ; bouton **Menu** (ou **Paramètres**) pour changer l'adresse du serveur.
- **Mise à jour :** pour les versions suivantes, l'application vérifie automatiquement si un nouvel APK est disponible
  sur votre serveur et vous propose **Mettre à jour** en un clic (vos réglages et votre compte sont conservés).

### Accès depuis l'extérieur (famille et amis)

Avec cette option, Kino a **sa propre adresse sur Internet**, par exemple **`https://monkino.duckdns.org`**.
Vos proches l'ouvrent dans leur navigateur, de chez eux ou en vacances, et se connectent avec leur compte. Rien à
installer de leur côté. La connexion est **chiffrée** (le petit cadenas 🔒 dans la barre d'adresse).

> [!IMPORTANT]
> Kino devient joignable depuis Internet : **chaque compte doit avoir un mot de passe solide** (au moins 12
> caractères, différent de vos autres mots de passe), surtout le vôtre (l'administrateur). Les programmes de
> téléchargement, eux, restent accessibles **uniquement** depuis l'ordinateur de Kino.
>
> Chaque personne ne peut lire que les films des médiathèques que vous lui avez ouvertes. Dans votre box, n'ouvrez
> que les deux portes indiquées plus bas (80 et 443), **jamais la 8096** : elle mène au serveur sans cette vérification.

Cela demande 4 choses, à faire une seule fois : une adresse fixe pour l'ordinateur dans votre box, une adresse web
gratuite (DuckDNS), son activation dans Kino, et l'ouverture de deux « portes » dans votre box.

#### a) Donner une adresse fixe à l'ordinateur de Kino

Votre box donne une adresse à chaque appareil de la maison (l'**Adresse IPv4**, voir l'étape 7), mais elle peut la
changer. Il faut lui demander de **toujours donner la même** à l'ordinateur de Kino, sinon l'accès depuis
l'extérieur s'arrêtera un jour sans prévenir.

1. Notez l'**Adresse IPv4** de l'ordinateur de Kino (`ipconfig` dans PowerShell, voir l'étape 7).
2. Ouvrez la page de réglages de votre box (voir le tableau du point d), cherchez le menu **DHCP** et ajoutez une
   **réservation** (on dit aussi *bail statique*, *bail permanent* ou *IP fixe*) pour l'ordinateur de Kino, avec
   cette adresse. En général, il suffit de choisir l'ordinateur dans une liste.

#### b) Créer votre adresse web (DuckDNS, gratuit)

Votre box a une adresse sur Internet, mais c'est une suite de chiffres qui peut changer. **DuckDNS** donne un nom
facile à retenir qui suit toujours la bonne adresse. Kino le tient à jour tout seul.

1. Allez sur https://www.duckdns.org et connectez-vous avec l'un des comptes proposés en haut de la page
   (Google, GitHub, Reddit…). C'est gratuit.
2. Dans la case **sub domain**, tapez le nom que vous voulez (par exemple `monkino` : en minuscules, sans espace
   ni accent ; s'il est déjà pris, essayez-en un autre), puis cliquez sur **add domain**.
3. En haut de la page, à côté de **token**, il y a un long code : c'est votre **jeton DuckDNS**. Gardez la page
   ouverte, vous allez le copier.

> [!CAUTION]
> Ce jeton est secret : avec lui, n'importe qui pourrait détourner votre adresse. Il va **uniquement** dans
> Kino.

#### c) Activer l'adresse dans Kino

Dans Kino, **Administration** › **Options** › **Activer l'accès extérieur** : écrivez **le nom seul** (par exemple `monkino`),
collez le **jeton**, puis **Activer**. Kino s'occupe de tout, et peut redémarrer une fois.

Si Windows demande d'autoriser Docker sur les réseaux, cliquez sur **Autoriser**.

#### d) Ouvrir deux portes dans votre box

Quand quelqu'un tape votre adresse, sa demande arrive à votre box. Il faut dire à la box de l'envoyer à
l'ordinateur de Kino. Cela s'appelle une **redirection de ports** (ou *NAT/PAT*). Il faut en créer **deux** :

| Port externe | Port interne | Protocole | Vers l'appareil |
|---|---|---|---|
| **443** | **443** | **TCP** | l'ordinateur de Kino (son adresse IPv4) |
| **80** | **80** | **TCP** | l'ordinateur de Kino (son adresse IPv4) |

Où trouver ce réglage selon votre box (les noms de menus peuvent varier un peu selon le modèle) :

| Box | Page de réglages | Menu à chercher |
|---|---|---|
| **Orange** (Livebox) | http://192.168.1.1 — mot de passe : par défaut, les 8 premiers caractères de la clé Wi-Fi (sous la box) | **Réseau avancé** › **NAT/PAT** (et **DHCP** pour le point a) |
| **Free** (Freebox) | http://mafreebox.freebox.fr | **Paramètres de la Freebox** › **Gestion des ports** (et **DHCP** › *Baux statiques*) |
| **SFR** (box SFR) | http://192.168.1.1 | **Réseau** › **NAT / Translation de ports** |
| **Bouygues** (Bbox) | https://mabbox.bytel.fr | **Services de la box** › **Redirection de ports** (ou *NAT/PAT*) |
| Autre | En général http://192.168.1.1 ou http://192.168.0.1 | Cherchez « redirection de ports », « NAT » ou « port forwarding » |

> [!IMPORTANT]
> Certaines box (la **Bbox** notamment) utilisent elles-mêmes le port 443 pour leur **accès à distance**. Dans ce
> cas, c'est la page de connexion de la box qui s'affiche au lieu de Kino. Désactivez l'**accès à distance** (ou
> *administration à distance*) dans les réglages de la box, puis vérifiez la redirection du port 443.

> [!NOTE]
> **Abonnés Free :** certaines lignes Free partagent leur adresse Internet avec d'autres abonnés, ce qui empêche
> d'ouvrir les ports 80 et 443. Dans votre **espace abonné** sur free.fr, menu **Ma Freebox**, cliquez sur
> **Demander une adresse IP fixe V4 full-stack** (gratuit), puis redémarrez la Freebox une demi-heure plus tard.

#### e) Vérifier

1. Attendez **2 minutes** : Kino obtient tout seul son certificat (le cadenas).
2. **Testez depuis l'extérieur de la maison :** sur votre téléphone, **coupez le Wi-Fi** (pour passer en 4G/5G),
   puis ouvrez **`https://monkino.duckdns.org`** (avec votre nom). La page de connexion de Kino doit s'afficher,
   avec le cadenas 🔒. Connectez-vous.

✅ **C'est réussi si :** Kino s'ouvre sur le téléphone en 4G/5G, avec le cadenas.

> [!TIP]
> **À la maison**, continuez d'utiliser l'adresse habituelle (`http://192.168.1.20:8080`, avec votre adresse) :
> certaines box ne savent pas ouvrir leur propre adresse Internet depuis l'intérieur.

#### f) Limiter le débit vers l'extérieur (recommandé)

Un film envoyé tel quel peut dépasser ce que votre connexion envoie, ou ce que reçoit le téléphone de vos proches.
Kino sait déjà reconnaître ceux qui regardent depuis l'extérieur. Il reste à choisir la limite, une seule fois :
**Administration** › **Général** › **Lecture hors de la maison**, indiquez **20** (une très bonne image en
1080p), puis **Enregistrer**. Mettez moins si votre connexion envoie peu (ADSL : 2 ou 3). À la maison, rien ne change.

Vous pouvez aussi donner une limite différente à chaque personne : **Administration** › **Utilisateurs**.

Dans le lecteur, le menu **Qualité** permet à chacun de choisir une image plus légère, pratique en 4G. Le choix est
retenu sur l'appareil.

**Pour tout le monde, à la maison comme dehors** : **Administration** › **Lecture et conversion** › **Qualité
maximale de lecture** fixe l'image la plus fine que reçoit chaque lecteur : **Originale** (4K quand le film l'est),
**1080p** ou **720p**. Au-dessus, le serveur réduit l'image pendant la lecture. 1080p soulage la carte graphique
et suffit sur un écran qui n'est pas 4K.

**Envoyer le film sur la télé (Chromecast, Google TV) :** avec cette adresse sécurisée (`https://…`), le
lecteur propose **Diffuser sur un écran** dans **Chrome**, sur ordinateur ou
sur téléphone Android, dès qu'un Chromecast ou une Google TV est allumé sur le même Wi-Fi. Choisissez la télé : le
film continue dessus, au même moment, et le lecteur sert de télécommande. Pour reprendre sur l'appareil, cliquez
à nouveau sur le bouton et choisissez cet appareil. Google n'autorise cela **que** depuis l'adresse `https://` : à la
maison aussi, ouvrez Kino avec elle pour diffuser.

**Envoyer le film sur une Apple TV (AirPlay) :** sur iPhone, iPad ou Mac avec **Safari**, le lecteur affiche le
bouton **AirPlay** (un écran avec un triangle) dès qu'une Apple TV est allumée sur le même Wi-Fi. Choisissez-la :
le film continue dessus, au même moment. AirPlay fonctionne avec l'adresse habituelle comme avec l'adresse
`https://…`. Les sous-titres que le serveur incruste (DVD, Blu-ray) s'affichent sur la télé ; les sous-titres
texte (SRT) peuvent ne pas s'y afficher.

**Installer Kino comme une application (téléphone, tablette, ordinateur) :** ouvrez l'adresse `https://…`, puis **Mes préférences** ›
**Installer Kino**. Si le bouton n'y est pas :

- **Android** (Chrome) : menu **⋮** › **Ajouter à l'écran d'accueil** › **Installer** ;
- **iPhone, iPad** (Safari) : bouton **Partager** › **Sur l'écran d'accueil** ;
- **ordinateur** (Chrome ou Edge) : l'icône **Installer** à droite de la barre d'adresse.

Kino apparaît alors avec son icône et s'ouvre en plein écran, sans barre de navigateur. Il n'y a
rien à mettre à jour : l'application affiche toujours la dernière version de Kino. Les navigateurs ne proposent
l'installation **que** depuis l'adresse `https://` : avec l'adresse de la maison (`http://192.168…:8080`), Kino
reste une simple page web. C'est aussi le cas pour
[emporter des films sans connexion](#emporter-des-films-sans-connexion-train-avion).

#### g) Inviter vos proches

1. Dans Kino : **Administration** › **Utilisateurs** › **Inviter quelqu'un**. Choisissez un modèle (Adulte,
   Enfant, Invité) et, si besoin, ajustez ses limites, puis **Créer le lien**.
2. Envoyez-lui le lien (**Copier le lien** ou **Partager…**). Une fois l'accès à distance réglé, le lien utilise
   votre adresse `https://monkino.duckdns.org` : il marche depuis chez la personne.
3. Elle ouvre le lien, choisit son nom et son mot de passe… et c'est tout. Le lien ne sert qu'une fois, pendant
   7 jours ; la liste des invitations dit qui l'a utilisé.

Vous pouvez aussi créer le compte vous-même (**Ajouter un utilisateur**) et envoyer l'adresse, le nom et le mot de
passe par deux moyens différents.

**Pour couper l'accès depuis l'extérieur :** **Administration** › **Options** › **Désactiver**.
Pour couper l'accès d'**une seule** personne : **Administration** › **Utilisateurs**, désactivez ou supprimez
son compte.

### Relier votre Kino à d'autres (la fédération)

Une personne que vous connaissez a aussi un Kino ? Reliez-les. Chacun garde son serveur, ses comptes et ses règles, et choisit
ce qu'il montre. Un groupe de Kino reliés s'appelle une **fédération**.

**Ce qu'il faut :** la clé « Kino » enregistrée dans **Administration** › **Clés et services**. Pour **créer** une fédération ou
prêter vos films, il faut aussi [l'accès depuis l'extérieur](#accès-depuis-lextérieur-famille-et-amis). Pour **rejoindre** et regarder, non.

**Commencer**

1. Dans Kino : **Administration** › **Fédération** › **Activer la fédération**. Cela prend une minute.
2. Donnez un nom à votre Kino, par exemple « Chez Camille ». Les autres le verront : évitez votre nom de famille.

**Vous avez reçu un lien**

1. **Rejoindre avec un lien** : collez-le, puis **Voir**. Kino montre le nom de la fédération et qui l'a créée.
2. Cochez les médiathèques à partager, ou aucune, puis **Rejoindre**. Si le bouton dit **Demander à entrer**, attendez d'être accepté.

**Vous créez la fédération**

1. **Créer une fédération** : donnez-lui un nom et cochez ce que vous partagez.
2. Dans **Inviter**, choisissez **Lien pour un seul Kino**, puis **Copier le lien** et envoyez-le à la personne. Elle entre tout de suite.
   Avec **Lien pour plusieurs**, vous acceptez chaque Kino un par un. Un lien marche 7 jours.

**Voir les titres des autres**

Ils arrivent tout seuls, une à deux minutes après l'entrée dans la fédération. Sous l'affiche, Kino écrit chez qui ils sont : « Chez Camille ».

- **Accueil** : une ligne **Chez les autres** montre les derniers arrivés.
- **Films** et **Séries** : ils sont mêlés aux vôtres. Pour ne voir que votre collection, choisissez **Chez moi seulement**.
- **Recherche** : ils viennent après vos titres.

Un film que vous avez déjà n'est pas montré une deuxième fois. Quand un Kino est éteint, ses titres restent visibles, en plus sombre.

Au début, seuls les **administrateurs** voient ces titres. Pour les ouvrir à quelqu'un d'autre : **Administration** › **Fédération** ›
**Qui voit les titres des autres ?** Les limites d'âge de chaque compte s'appliquent, et un titre dont l'âge est inconnu reste caché aux comptes limités.

**Regarder un film ou une série d'un autre Kino**

Ouvrez la fiche et cliquez sur **Lire** : c'est le même lecteur que pour vos films, sur l'ordinateur, le téléphone et la télé. Vous reprenez où vous en
étiez, même sur un autre appareil, depuis **Reprendre** sur l'accueil.

| Kino dit… | Pourquoi, et que faire |
|---|---|
| Ce Kino ne répond pas pour l'instant | Il est éteint, ou sa connexion est coupée. Réessayez plus tard. |
| Ce Kino prête déjà autant de films qu'il le permet | Son propriétaire a fixé une limite. Réessayez plus tard. |
| L'autre Kino ne peut pas envoyer ce titre dans un format que cet écran lit | Essayez sur un autre appareil : l'application Android lit plus de formats que le navigateur. |
| Ce titre n'est plus partagé, ou l'autre Kino n'est pas à jour | Son propriétaire l'a retiré, ou doit mettre Kino à jour. |

Un titre d'un autre Kino ne se télécharge pas sur un téléphone.

**Choisir combien vous prêtez**

Regarder chez vous utilise **votre** connexion et **votre** ordinateur. Dans **Administration** › **Fédération** › **Ouvrir**, la carte
**Jusqu'où tu prêtes** fixe des limites :

| Réglage | Au départ | À savoir |
|---|---|---|
| Films en même temps, pour toute la fédération | 3 | Baissez-le si votre connexion est lente. |
| Dont, pour un même Kino | 2 | |
| Débit le plus élevé pour un film | 20 Mbit/s | Un film en Full HD demande souvent 8 à 12 Mbit/s. Comptez avec le débit d'**envoi** de votre box, plus faible que celui de réception. |
| Convertir la vidéo quand il le faut | Oui | C'est le travail le plus lourd. Désactivez-le sur un petit NAS. |

Juste en dessous, **Regardé chez toi en ce moment** montre le titre et le Kino qui le lit, jamais la personne.

**Garder la main**

| Pour… | Cliquez sur |
|---|---|
| Ne plus rien partager, même à un film en cours | **Couper tout de suite** |
| Ne plus répondre à un Kino, dans toutes vos fédérations | **Bloquer** |
| Faire sortir un Kino (si vous avez créé la fédération) | **Exclure** |
| Partir | **Quitter la fédération** |
| Tout arrêter | **Désactiver**, en bas de la page Fédération |

Les membres voient le nom et l'adresse de votre Kino, jamais qui l'utilise. Un doute sur une personne ? Comparez au téléphone la **signature**
affichée sur vos deux pages.

⚠️ **Ne partagez que ce que vous avez le droit de montrer.** Prêter des films protégés à d'autres foyers demande le plus souvent l'accord de
leurs ayants droit. [En savoir plus sur la fédération](docs/FEDERATION.md).

---

## En cas de problème

*Si Kino s'ouvre, commencez par **Administration** › **État du serveur** : il indique souvent ce qui cloche.*

| Ce que vous voyez | Ce qu'il faut faire |
|---|---|
| La page `http://localhost:8080` ne s'ouvre pas | Ouvrez Docker Desktop et attendez **Engine running** (vert). Puis, dans PowerShell ouvert dans `C:\Kino-v2\installation` : `docker compose up -d`. Attendez une minute et rechargez la page (**F5**). |
| PowerShell dit que « docker » n'est pas reconnu | Docker Desktop n'est pas lancé, ou l'ordinateur n'a pas été redémarré après son installation. |
| PowerShell dit qu'il ne trouve pas `.env.example` ou `compose.yaml` | PowerShell n'est pas ouvert dans le bon dossier. Fermez-le et refaites l'étape 4.1 : la ligne doit se terminer par `C:\Kino-v2\installation>`. |
| Docker répond **The container name "/kino" is already in use** | Une autre installation de Kino (la v1) existe sur cet ordinateur. Rien n'a été abîmé. Suivez [Installer Kino v2 à côté de Kino v1](docs/INSTALLATION.md). |
| Docker parle de **virtualization** | Voir l'encadré « Virtualization support not detected » de l'étape 2. |
| Kino s'ouvre mais aucun film n'apparaît | Patientez (l'analyse peut prendre du temps). Sinon, ouvrez **Administration** › **Médiathèques** › **Ajouter un dossier de cet ordinateur** : votre dossier doit être dans **Dossiers que Kino voit**, avec **Dans : Films** ou **Dans : Séries**. |
| Un film est mal reconnu (mauvaise affiche) | Renommez le fichier avec le titre exact et l'année entre parenthèses, puis **Administration** › **Médiathèques** › **Analyser toutes les médiathèques**. |
| L'écran de bienvenue de l'étape 6 n'apparaît plus | Il a été interrompu après la création du compte. Connectez-vous sur `http://localhost:8080`, puis ajoutez vos films dans **Administration** › **Médiathèques** › **Ajouter un dossier de cet ordinateur**. |
| Un autre écran de la maison n'accède pas à Kino | Vérifiez l'adresse (`ipconfig`, ligne Adresse IPv4), le **`:8080`** à la fin, et que les deux appareils sont sur la même box. Vérifiez aussi que vous avez cliqué sur **Autoriser** dans la fenêtre du pare-feu. |
| Kino ne s'ouvre pas depuis l'extérieur | Testez bien en 4G/5G, Wi-Fi coupé. Vérifiez les deux redirections (80 et 443) dans la box, et que l'adresse IPv4 de l'ordinateur n'a pas changé (`ipconfig`). Abonnés Free : voir l'encadré « adresse IP fixe V4 full-stack ». Dans PowerShell, `docker logs kino-caddy` et `docker logs kino-duckdns` donnent des indices (`KO` côté DuckDNS = jeton ou nom mal recopié). |
| Le navigateur parle d'un certificat ou d'une connexion « non sécurisée » | Attendez quelques minutes après le démarrage. Si ça dure, c'est que la box n'envoie pas encore les ports 80 et 443 à l'ordinateur de Kino. |
| Fédération : « Ce Kino ne répond pas » | L'autre Kino est éteint, ou son accès depuis l'extérieur ne marche pas. Demandez à cette personne d'ouvrir sa propre adresse `https://…` en 4G/5G. Vérifiez aussi que le lien a été copié en entier. |
| Fédération : les titres d'un Kino n'apparaissent pas | Attendez deux minutes, puis **Administration** › **Fédération** › ouvrez la fédération › **Vérifier**. À côté de son nom, Kino écrit combien de titres il prête. S'il n'y a rien, demandez à cette personne si elle a coché une médiathèque. Si seul un compte ne les voit pas, ouvrez-les-lui dans **Qui voit les titres des autres ?** |
| Impossible de garder un film sur l'appareil | Ouvrez Kino avec son adresse `https://…` (pas `http://192.168…`) : les navigateurs ne gardent des films qu'avec elle. Vérifiez aussi que la fonction n'est pas coupée (**Administration** › **Fonctionnalités**) et que la personne a le droit **Télécharger** (**Administration** › **Utilisateurs**). |
| Un téléchargement s'est arrêté (« interrompu ») | Kino a été fermé ou l'appareil s'est mis en veille. Dans **Ma liste** › **Téléchargés**, relancez-le et gardez Kino ouvert jusqu'à la fin. |
| `docker compose up -d` s'arrête sur **dependency failed to start: container kino-vpn is unhealthy** | Le VPN met parfois une minute à se connecter, et Docker n'a pas attendu. Patientez une minute, puis relancez `docker compose up -d` : les services restés éteints démarrent. |
| Rien ne se télécharge (option demandes) | Le VPN ne se connecte sans doute pas. Dans PowerShell : `docker logs kino-vpn`. Si le texte parle de clé (*key*) ou d'authentification, refaites l'étape « b) Obtenir le jeton de votre VPN » avec un **nouveau** jeton, puis entrez-le dans **Administration** › **Options** › **Changer le VPN ou les dossiers**. |

**Toujours bloqué ?** Sur cette page GitHub, cliquez sur l'onglet **Issues** en haut, puis **New issue**
(il faut un compte GitHub gratuit). Décrivez l'étape où vous êtes, ce que vous avez fait et ce que vous voyez
(une capture d'écran aide beaucoup). ⚠️ **N'y collez jamais le contenu de votre fichier `.env`.**

---

## Le projet Kino

Kino est un logiciel **libre et gratuit**, construit à partir de [Jellyfin](https://jellyfin.org), autour d'une
idée : votre collection de films mérite un écrin beau, simple et qui vous appartient entièrement.

> **État :** en développement. Ça marche, mais des choses peuvent encore changer.

**Règle d'or :** Kino doit toujours rester **utilisable et intuitif pour le plus grand nombre** : aucune fonction
n'est ajoutée si elle complique la vie d'un utilisateur non technicien.

**Ce que Kino veut être :**
- **Une interface de cinéphile** : fiches de films riches, réalisateurs et filmographies, sagas, collections.
- **Un partage facile** : profils, contrôle parental, invitations simples, accès sécurisé pour la famille et les amis.
- **Une installation clé en main**, sur un PC, un NAS ou un serveur.
- **Partout** : d'abord le navigateur, puis Android / Google TV, puis d'autres appareils.
- **Compatible** : les applications Jellyfin existantes fonctionnent avec un serveur Kino.

**Et ensuite ?** [La feuille de route](docs/PLAN.md), dont le grand projet : [relier plusieurs Kino entre eux](docs/FEDERATION.md).

**Pour les curieux et les développeurs :** le [guide technique](docs/TECHNIQUE.md), et [toutes les documentations](docs/README.md).
Pour voir l'interface sans rien installer, ouvrez `web/index.html` dans un navigateur : c'est une démonstration avec des
films fictifs.

**Licence :** [GNU GPL v2](LICENSE), comme Jellyfin. Kino n'est pas affilié au projet Jellyfin.
