# Architecture technique

Ce document tient lieu de cahier des charges technique. Les raisons des choix sont dans [decisions.md](decisions.md).

## Vue d'ensemble

```mermaid
flowchart LR
    V[Visiteur] --> N[Next.js]
    N --> A[API FastAPI]
    A --> P[(PostgreSQL)]
    W[Worker] --> P
    W --> R[Resend]
    R --> D[DOELYS et client]
```

| Composant | Rôle | Emplacement |
|---|---|---|
| Next.js | Affiche le site et transmet les formulaires depuis son serveur | `frontend/` |
| API | Valide et enregistre les demandes | `backend/app/main.py` |
| PostgreSQL | Conserve les demandes et les e-mails à envoyer | `backend/migrations/` |
| Worker | Envoie les e-mails et gère les nouvelles tentatives | `backend/app/worker.py` |

Seul le worker reçoit la clé Resend. Seul le serveur Next.js connaît l'adresse de l'API et son jeton : aucun navigateur ne l'appelle.

## Frontend

| Dossier | Contenu |
|---|---|
| `content/` | Tous les textes, en français (`fr.ts`) et en anglais (`en.ts`). Les deux fichiers ont la même structure, vérifiée par TypeScript |
| `app/` | Les pages, sous `/fr` et `/en`, les métadonnées, le plan du site et `robots.txt` |
| `app/styles/` | Les styles de la V9, une feuille par partie de page |
| `components/` | L'en-tête, le pied de page, les sections, la fenêtre et le formulaire de contact |
| `components/scenes/` | Les animations dessinées dans un `<canvas>` : globe, pictogrammes et boucles de « Notre approche » |
| `lib/motion.ts` | L'horloge commune des animations, leur pause et l'image fixe |
| `lib/actions.ts`, `lib/api.ts` | L'envoi du formulaire à l'API, côté serveur uniquement |
| `proxy.ts` | La redirection de `/` vers `/fr` ou `/en` |
| `e2e/` | Les tests dans un navigateur |

Les pages sont générées à la construction. Le JavaScript sert seulement aux animations, au menu mobile, à la fenêtre de contact et à l'envoi du formulaire sans rechargement. Sans lui, le site reste lisible, et le formulaire fonctionne sur sa propre page. Seule exception : la page 404 reste vide (voir les [points ouverts](points-ouverts.md)).

## Docker Compose

En développement, Docker Compose lance tous ces composants. L'API, le worker et les migrations partagent la même image. Les migrations s'exécutent à chaque démarrage, avant l'API et le worker. Le service `e2e`, lancé seulement à la demande, exécute les tests dans un navigateur contre le site en cours d'exécution.

## Parcours d'une demande

1. Le serveur Next.js reçoit le formulaire et le transmet à `POST /v1/inquiries`, avec le jeton de l'API et l'adresse IP du visiteur.
2. L'API enregistre, dans une même transaction, la demande et deux e-mails en attente : la notification à DOELYS et l'accusé de réception au client.
3. L'API confirme. Une panne de Resend n'a donc aucun effet sur le visiteur.
4. Le worker envoie les e-mails en attente et enregistre le résultat.

C'est le *Transactional Outbox Pattern* : une demande ne peut pas être enregistrée sans ses e-mails, ni l'inverse.

## Données

**`inquiries`** contient les demandes de contact et de devis. Le statut de traitement vaut `new`, `in_progress` ou `closed`.

**`outbox_emails`** contient les e-mails et leur suivi : statut, nombre de tentatives, dernière erreur, identifiant Resend et date d'envoi. Supprimer une demande supprime aussi ses e-mails.

| Statut d'envoi | Signification |
|---|---|
| `pending` | En attente, ou nouvelle tentative prévue |
| `sent` | Accepté par Resend |
| `failed` | Abandonné après 16 tentatives, soit environ 18 heures |

Une fois la cause corrigée, cette commande remet les e-mails abandonnés en file :

```sh
docker compose exec worker python -m app.worker --retry-failed
```

## Idempotence

Rejouer la même opération ne doit pas la produire deux fois. Cela ne protège pas contre les abus, traités plus bas.

**Demandes.** Un double clic, un rechargement de page ou une nouvelle tentative après une coupure réseau peuvent envoyer deux fois la même requête.

1. L'API traite les demandes une à une, grâce à un verrou PostgreSQL tenu le temps de la transaction.
2. Elle cherche une demande reçue depuis moins de 10 minutes dont **tous** les champs sont identiques : nom, adresse, message, type et langue.
3. Si elle existe, l'API renvoie son identifiant avec le code 200, sans rien enregistrer ni envoyer. Sinon, elle crée la demande et répond 201.

Le visiteur voit la même confirmation dans les deux cas. Un prospect peut envoyer autant de demandes différentes qu'il le souhaite, et renvoyer la même après 10 minutes.

**E-mails.** Chaque e-mail porte une clé que Resend reconnaît pendant 24 heures. Les 16 tentatives tiennent dans ce délai : aucune ne peut envoyer l'e-mail une seconde fois.

## Protection contre les abus

| Protection | Effet |
|---|---|
| Jeton `API_TOKEN` | Sans lui, l'API répond 401 |
| Limite horaire | Au-delà de `MAX_INQUIRIES_PER_HOUR` demandes (5 par défaut) en une heure, pour un même visiteur ou une même adresse e-mail, l'API répond 429. Une requête rejouée ne compte pas |
| Empreinte du visiteur | HMAC-SHA256, avec le jeton pour clé, du réseau /32 (IPv4) ou /64 (IPv6) du visiteur. Elle est enregistrée dans `inquiries.client_hash`, et l'adresse IP ne l'est jamais |
| Champ piège | Un champ `website` invisible. S'il est rempli, l'API répond 422 |
| Taille des requêtes | 32 Ko au plus. Au-delà, l'API répond 413 |
| Journaux | Nom des champs refusés, début de l'empreinte et identifiant des demandes, jamais le contenu saisi |

Next.js prend l'adresse du visiteur dans la dernière valeur de `X-Forwarded-For`, la seule que le proxy de production peut garantir. Docker Compose relève la limite à 100 demandes par heure, car tous les tests viennent de la même adresse.

## Contrat d'API

En développement, le contrat complet est sur <http://localhost:8000/docs>. Les erreurs ont toutes le même format, avec des codes que le frontend traduit :

```json
{ "code": "validation_error", "fields": [{ "field": "email", "code": "missing" }] }
```

| Code | Cas |
|---|---|
| 401 | Jeton absent ou faux |
| 411, 413 | Longueur de la requête non indiquée, ou requête trop grande |
| 422 | Champ invalide, ou champ piège rempli |
| 429 | Limite horaire atteinte |
| 503 | Base de données indisponible |

## Ce qui n'existe pas encore

- **Avant la mise en ligne :** le suivi de la remise des e-mails par les webhooks Resend, qui exige le domaine vérifié.
- **Plus tard :** l'espace d'administration. Il s'appuiera sur les deux tables ci-dessus.
