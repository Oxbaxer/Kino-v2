# Kino pour Android et Android TV / Google TV

🇬🇧 [In English](README.md)

Pour l'installer, suivez le [guide complet](../README.md#lapplication-android-et-android-tv-apk). Cette page explique comment l'application est faite et comment la fabriquer.

Une seule application (`app/src/main/java/app/kino/tv/`) pour **Android TV / Google TV** et pour les **téléphones et tablettes Android** :

- **La même interface que Kino, toujours à jour :** elle affiche les pages servies par votre serveur dans une WebView, qui ne peut pas aller ailleurs que sur ce serveur. Elle s'adapte seule à la télé (paysage, télécommande) ou au téléphone (tactile, portrait ou paysage).
- **Un lecteur natif, Media3 ExoPlayer, aux couleurs de Kino (`NativePlayerController.java`, `KinoPlayerChrome.java`) :** décodage matériel des fichiers MKV et MP4, HEVC, AV1, VP9, AC-3, E-AC-3 ; Dolby Atmos, TrueHD, DTS et DTS-HD transmis intacts par HDMI quand la télé ou l'ampli les accepte ; sous-titres SRT, ASS, PGS et WebVTT ; conversion par le serveur si nécessaire. Chapitres, style et position des sous-titres, synchronisation 24p sous Android 11 et plus. Reprise, « vu », épisode suivant et journal restent synchronisés avec Kino.
- **Film réduit et petite fenêtre (téléphones et tablettes) :** « Réduire » met le lecteur dans un coin pendant que l'on parcourt Kino (`CornerWindow.java`). Quitter l'application pendant un film le garde dans une petite fenêtre au-dessus des autres (`PictureInPicture.java`, Android 8 et plus). Jamais sur une télé.
- **Diffusion (`CastManager.java`, `cast-plus.js`) :** **Cast+**, directement vers l'application Kino d'une télé en qualité d'origine, et **Google Cast** classique (Chromecast).
- **Films gardés hors connexion (`NativeDownloads.java`, `gestion/downloads-app.js`) :** le téléchargement est confié à Android et continue écran éteint ou application fermée. Les fichiers restent dans le dossier de l'application et disparaissent avec elle. Un téléchargement coupé par le réseau doit être relancé depuis le début.
- **Mise à jour en un clic (`UpdateManager.java`) :** au démarrage, ou depuis « Mes préférences », carte « Application Kino », l'application lit `<serveur>/tv/version.json`. Si une version plus récente est sur le serveur, elle propose « Mettre à jour », la télécharge et ouvre l'installateur d'Android.

## Fabriquer l'application (Docker, APK signé)

Depuis la racine du dépôt :

```powershell
docker run --rm -v "${PWD}:/repo" -v kino-android-sdk:/sdk -v kino-android-home:/root/.android -v kino-gradle-cache:/home/gradle/.gradle -w /repo/android-tv gradle:8.10.2-jdk17 sh build.sh
```

L'APK signé est écrit dans `gestion/tv/kino-tv.apk` (et `kino-android.apk`), avec `gestion/tv/version.json`. `kino-web` les sert aux adresses `/tv/kino-tv.apk` et `/tv/version.json`.

Une clé de signature est créée une seule fois dans le volume Docker `kino-android-home` (`/root/.android/kino-release.jks`). Gardez ce volume, ou une copie de la clé en lieu sûr : sans elle, Android refusera les mises à jour et il faudra désinstaller l'application. Ne la publiez jamais.
