# Essai de la fédération · Federation trial

🇫🇷 Deux serveurs Jellyfin neufs qui ne se connaissent pas, une fausse ligne Internet entre eux, et le prototype de la porte et du relais. Ce n'est **pas** une partie de l'installation : l'essai
répond aux questions de [docs/FEDERATION.md](../../docs/FEDERATION.md). Rien n'est publié sur le réseau, et tout est effacé à la fin.

🇬🇧 Two brand-new Jellyfin servers that know nothing of each other, a simulated Internet line between them, and the prototype door and relay. This is **not** part of the installation: the trial
answers the questions of [docs/FEDERATION.en.md](../../docs/FEDERATION.en.md). Nothing is published on the network, and everything is erased at the end.

```sh
sh run.sh                     # environ 4 minutes, avec Docker · about 4 minutes, needs Docker
node --test *.test.mjs        # les tests seuls · the tests alone
node scale.mjs                # cent Kino · a hundred Kinos (Linux, or the node:24-alpine image)
```

| Fichier · File | Rôle · Role |
|---|---|
| `relay.mjs` | Le relais (chez le spectateur) et la porte (chez l'ami) · The relay (at the viewer's) and the door (at the friend's) |
| `line.mjs` | La ligne : délai et débit d'envoi · The line: delay and upload speed |
| `clips.sh`, `setup.mjs` | Films de test, comptes et médiathèques · Test films, accounts and libraries |
| `serve.mjs`, `measure.mjs` | Ce qui tourne, ce qui est mesuré · What runs, what is measured |
| `scale.mjs` | Le catalogue de 100 Kino dans un fichier · The catalogue of 100 Kinos in one file |
| `catalogue.mjs` | Le vrai catalogue de Kino avec 100 Kino, une minute, sans Docker · Kino's real catalogue with 100 Kinos, one minute, without Docker |

Le prototype n'a ni signature des Kino, ni limite de débit : il sert à mesurer, pas à être ouvert sur Internet. · The prototype has neither Kino signatures nor speed limits: it is for measuring, not for exposing to the Internet.
