# Décisions techniques

## Décidé par le responsable du projet le 5 décembre 2026

| Sujet | Décision |
|---|---|
| Applications | Frontend et backend séparés |
| Frontend | Next.js, React, TypeScript, Tailwind CSS, Turbopack, Node.js 24 |
| Backend | FastAPI, Pydantic, SQLAlchemy 2, Alembic, pytest, Ruff |
| Données | PostgreSQL dès le MVP, source de vérité des demandes |
| E-mails | Resend pour l'envoi uniquement, avec une outbox et un worker dédié |
| Formulaires | Transmis par le serveur Next.js, jamais par le navigateur |
| Langues | Français et anglais dès le MVP, sur `/fr` et `/en`. La racine redirige selon le navigateur, vers le français par défaut |
| Confirmation | La réception est confirmée dès l'enregistrement dans PostgreSQL, sans attendre les e-mails (F-16) |
| Animations | F-24 est respectée : une commande accessible au clavier arrête et reprend les animations, et le réglage `prefers-reduced-motion` est pris en compte |
| Abus | Aucune mise en production du formulaire sans les protections prévues au lot 3 |
| Docker | Docker Compose lance tout le projet, frontend compris |

## Choisi pendant le lot 0

**Python 3.14.** Toutes les dépendances sont compatibles avec 3.13, 3.14 et 3.15. La version 3.14 est stable depuis plus d'un an.

**Ni Redis ni Celery.** PostgreSQL sait distribuer les e-mails entre plusieurs workers sans envoi en double. Le volume attendu ne justifie pas un service de plus.

**Requêtes rejouées repérées par leur contenu, pendant 10 minutes (à valider).** Une clé générée dans la page ne conviendrait pas : les pages sont statiques, donc tous les visiteurs sans JavaScript partageraient la même. Dix minutes couvrent un double clic, un rechargement ou une nouvelle tentative. La première version comparait moins de champs pendant 24 heures, ce qui pouvait écarter une relance légitime. Mieux vaut un doublon à trier qu'une demande perdue.

**Accusé de réception sans contenu saisi.** N'importe qui peut entrer l'adresse d'un tiers. Reprendre son nom ou son message permettrait d'envoyer du texte libre depuis le domaine DOELYS.

**Toutes les erreurs d'envoi sont retentées.** Distinguer les erreurs définitives ajouterait du code et risquerait d'abandonner des e-mails à cause d'une simple erreur de configuration.

**Aucune origine CORS autorisée.** Aucun navigateur n'appelle l'API.

**Envoi simulé par défaut.** Un envoi réel exige `EMAIL_BACKEND=resend` et la configuration complète.

**Test de démarrage seul côté frontend.** Les tests dans un navigateur arriveront au lot 1, avec les premières pages.
