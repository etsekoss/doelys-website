# Architecture technique

Ce document tient lieu de cahier des charges technique. Les raisons des choix sont dans [decisions.md](decisions.md).

## Vue d'ensemble

```mermaid
flowchart LR
    V[Visiteur] --> N[Next.js]
    N -- "lot 3" --> A[API FastAPI]
    A --> P[(PostgreSQL)]
    W[Worker] --> P
    W --> R[Resend]
    R --> D[DOELYS et client]
```

| Composant | Rôle | Emplacement |
|---|---|---|
| Next.js | Affiche le site ; transmettra les formulaires depuis son serveur (lot 3) | `frontend/` |
| API | Valide et enregistre les demandes | `backend/app/main.py` |
| PostgreSQL | Conserve les demandes et les e-mails à envoyer | `backend/migrations/` |
| Worker | Envoie les e-mails et gère les nouvelles tentatives | `backend/app/worker.py` |

Seul le worker reçoit la clé Resend.

En développement, Docker Compose lance tous ces composants. L'API, le worker et les migrations partagent la même image. Les migrations s'exécutent à chaque démarrage, avant l'API et le worker.

## Parcours d'une demande

1. Next.js envoie la demande à `POST /v1/inquiries`.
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

## Protection contre les doublons

- **Demandes :** une demande ayant la même adresse e-mail, le même type et le même message qu'une autre reçue depuis moins de 24 heures renvoie la première.
- **E-mails :** chaque e-mail porte une clé que Resend reconnaît pendant 24 heures. Une nouvelle tentative ne l'envoie donc pas deux fois.

## Contrat d'API

En développement, le contrat complet est sur <http://localhost:8000/docs>. Les erreurs ont toutes le même format, avec des codes que le frontend traduit :

```json
{ "code": "validation_error", "fields": [{ "field": "email", "code": "missing" }] }
```

## Ce qui n'existe pas encore

- **Lot 3 :** le formulaire, l'accès réservé au serveur Next.js, la protection contre les abus et le suivi de la remise des e-mails par les webhooks Resend.
- **Plus tard :** l'espace d'administration. Il s'appuiera sur les deux tables ci-dessus.
