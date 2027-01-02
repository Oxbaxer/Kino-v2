# Comment les Kino se parlent

🇬🇧 [In English](FEDERATION-PROTOCOL.en.md)

La description publique du langage de la fédération, **version 1**, pour qui veut la vérifier ou écrire un programme compatible. Pour comprendre l'idée sans technique :
[la fédération](FEDERATION.md). Le code : [services/federation](../services/federation/).

## 1. L'essentiel

- Chaque Kino a une **paire de clés Ed25519**, créée une fois. La clé publique, en base64url (43 caractères), est son **identifiant**. L'adresse peut changer, pas l'identifiant.
- Tout passe par une seule adresse : `POST https://<adresse>/federation/v1`, en JSON, 512 Ko au plus.
- Chaque message et chaque réponse est **signé**. Il n'y a ni mot de passe, ni jeton, ni serveur central.
- Une fédération est une **liste signée** par le Kino qui l'a créée, son responsable.

## 2. Un texte signé

```json
{ "b": "<le JSON, en texte>", "s": "<la signature, en base64url>" }
```

La signature porte sur `kino-<sorte>-1`, un saut de ligne, puis `b` tel quel. La sorte est `message`, `answer`, `card` ou `roster` : un texte d'une sorte n'est jamais accepté pour une autre. On vérifie la signature
sur `b` tel qu'il est reçu, avant de s'en servir.

| Sorte | Contenu de `b` | Signé par |
|---|---|---|
| `message` | `v`, `from`, `to`, `at` (millisecondes), `nonce` (16 octets en base64url), `kind`, `data` | `from` |
| `answer` | `from`, `to`, `re` (le `nonce` du message), `status`, `data` | `from` |
| `card` | `id`, `name`, `address` (vide si le Kino n'est pas joignable), `at` ; 1 000 caractères au plus | `id` |
| `roster` | `fed`, `name`, `rev`, `closed`, `at`, `cards` (200 au plus) | le responsable |

Un message est refusé s'il n'est pas pour nous, s'il a plus de dix minutes d'écart avec notre horloge, ou si un membre a déjà utilisé ce `nonce`.

## 3. Le lien

`https://<adresse>/#/federation/<code>`. Le code est en base64url et fait 81 octets : la version (1), la fédération (16), la clé du responsable (32), le numéro de l'invitation (8), son secret (24).
Il est après le `#` : le navigateur ne l'envoie à aucun serveur.

Le secret n'est jamais transmis. Le Kino invité prouve qu'il le connaît : `proof` = HMAC-SHA-256 du texte `kino-join-1`, saut de ligne, `fed`, saut de ligne, son identifiant, avec le secret pour clé. Cette preuve ne
sert à personne d'autre. Un lien marche 7 jours, pour un seul Kino qui entre aussitôt, ou pour plusieurs que le responsable accepte un par un. Un Kino exclu doit toujours être accepté de nouveau.

## 4. Les messages

| `kind` | De qui | `data` | Réponse |
|---|---|---|---|
| `look` | Qui a un lien | `fed`, `invite`, `proof` | `name`, `steward`, `members`, `one` |
| `join` | Qui a un lien | de même, et `card` | `state` : `in` avec `roster`, ou `waiting` |
| `list` | Un membre, ou un Kino en attente | `fed`, `rev` | `state`, et `roster` s'il est plus récent |
| `news` | Le responsable | `fed`, `roster` | rien |
| `card` | Un membre, au responsable | `fed`, `card` | rien |
| `leave` | Un membre, au responsable | `fed` | rien |
| `hello` | Un membre | `fed` | `protocol` |
| `title` | Un membre | `fed`, `title` (numéro interne) | `shared` si ce titre est partagé avec cette fédération |

`status` vaut 200, 400 (illisible), 403 (refusé), 409 (fédération complète), 410 (lien fini, ou plus membre) ou 426 (version inconnue). **403 ne dit jamais pourquoi** : inconnu, bloqué, coupé, titre non partagé ou titre absent
donnent la même réponse. Un message qui n'est pas entier, signé et pour nous reçoit une erreur HTTP 400 sans réponse signée ; trop de messages, 429 ; un `nonce` déjà vu, 409.

## 5. La liste des membres

- Elle ne vaut que signée par le responsable, avec un `rev` **plus grand** que celui que l'on a. Une ancienne liste ne revient donc jamais.
- Le responsable l'envoie à chacun à chaque changement (`news`). Chacun la redemande aussi toutes les dix minutes, ou chaque minute en attendant d'être accepté. Si le responsable ne répond pas, trois autres membres sont interrogés : la
  signature suffit à lui faire confiance.
- Ne plus y figurer, c'est être sorti. Seul un nouveau lien permet de revenir.
- `closed` ferme la fédération pour tous.

## 6. Ce que fait chaque Kino

- **Refuser par défaut.** Un titre n'est accordé qu'à un membre présent dans la liste, non bloqué, quand le partage n'est pas coupé, et si son fichier est dans une médiathèque cochée. C'est vérifié à chaque demande.
- **Ne joindre que l'Internet public.** Une adresse doit être en HTTPS avec un nom. Le nom est résolu, les adresses privées sont écartées, et aucune redirection n'est suivie. Un membre ne peut donc pas faire
  frapper votre Kino à une porte de votre réseau.
- **Limiter.** 120 messages par minute pour chaque Kino connu, 300 pour tous les inconnus réunis, et 10 par seconde et par adresse dans nginx.

## 7. Ce que cela ne protège pas

- Les membres voient le **nom**, l'**adresse** et l'identifiant des autres. Un Kino exclu garde ce qu'il a déjà vu.
- Un membre injoignable apprend une exclusion à sa prochaine vérification. D'ici là, il peut encore accorder **ses propres** titres au Kino exclu.
- Avec Caddy, tous les visiteurs d'Internet partagent la même limite dans nginx : quelqu'un qui inonde la porte peut retarder les messages. Il n'obtient rien.
- Il n'y a qu'un responsable. S'il disparaît, la fédération continue telle quelle, sans pouvoir changer de membres. Plusieurs responsables viendront plus tard.
- Qui vole la clé d'un Kino parle en son nom jusqu'à son exclusion. Elle est dans le volume `kino-federation`.

## 8. Les versions

`v` est le numéro du langage. Un champ inconnu est ignoré et un `kind` inconnu reçoit 403 : des ajouts restent donc possibles sans changer de numéro. Un changement incompatible prend le numéro suivant.
