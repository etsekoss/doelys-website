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

**Requêtes rejouées repérées par leur contenu, pendant 10 minutes.** Validé par le responsable du projet le 5 décembre 2026. Une clé générée dans la page ne conviendrait pas : les pages sont statiques, donc tous les visiteurs sans JavaScript partageraient la même. Dix minutes couvrent un double clic, un rechargement ou une nouvelle tentative. La première version comparait moins de champs pendant 24 heures, ce qui pouvait écarter une relance légitime. Mieux vaut un doublon à trier qu'une demande perdue.

**Accusé de réception sans contenu saisi.** N'importe qui peut entrer l'adresse d'un tiers. Reprendre son nom ou son message permettrait d'envoyer du texte libre depuis le domaine DOELYS.

**Toutes les erreurs d'envoi sont retentées.** Distinguer les erreurs définitives ajouterait du code et risquerait d'abandonner des e-mails à cause d'une simple erreur de configuration.

**Aucune origine CORS autorisée.** Aucun navigateur n'appelle l'API.

**Envoi simulé par défaut.** Un envoi réel exige `EMAIL_BACKEND=resend` et la configuration complète.

## Choisi pendant les lots 1 à 4

**Les styles de la V9 sont repris tels quels.** Ils sont répartis en une feuille par partie de page, dans `frontend/app/styles/`. Les couleurs, la police et les courbes d'animation sont des jetons Tailwind, dans `frontend/app/globals.css`. La palette par défaut de Tailwind est retirée, ce qui écarte tout vert. Réécrire ces styles en classes utilitaires aurait multiplié les écarts avec la V9. À 1440, 1024, 768, 390 et 320 pixels, les pages ont la même hauteur que la V9, et moins de 0,3 % des pixels diffèrent, surtout à cause du lien de langue.

**Site entièrement statique.** Toutes les pages sont générées à la construction. L'option `cacheComponents` de Next.js est désactivée : avec elle, une page inexistante répondait 200 au lieu de 404.

**Lien vers l'autre langue.** Absent de la V9, il est placé après les liens de l'en-tête (« EN » ou « FR ») et à la fin du menu mobile (« English » ou « Français »). Sur une page légale, il mène à sa traduction. Les ancres de la V9 (`#pourquoi`, `#capacites`, etc.) restent les mêmes dans les deux langues.

**Commande des animations (F-24) dans le bandeau bas de l'accueil**, à côté de l'indication de défilement. Ce bouton arrête et reprend le globe, les pictogrammes, les boucles de « Notre approche » et le bandeau défilant. Il est masqué sous 821 pixels et quand `prefers-reduced-motion` est activé, car les animations y sont déjà arrêtées.

**Animations arrêtées d'office** sous 821 pixels de large, quand `prefers-reduced-motion` est activé et sur les appareils trop lents (moins de 15 images par seconde pendant une seconde). Une image fixe les remplace. Les animations ne tournent que lorsqu'elles sont visibles à l'écran.

**Formulaire de contact.** Comme dans la V9, chaque lien « Contact » ou « Nous contacter » ouvre le formulaire dans une fenêtre. Sans JavaScript, ces liens mènent à la page `/fr/contact` ou `/en/contact`, où le formulaire fonctionne aussi. Le formulaire passe par une *Server Action* de Next.js. Après un échec réseau, les champs restent remplis.

**Protection contre les abus (F-19)**, sans service tiers ni cookie :

- l'API refuse toute requête sans le jeton `API_TOKEN`, que seul le serveur Next.js connaît ;
- au-delà de 5 demandes en une heure, venant d'un même visiteur ou visant une même adresse e-mail, l'API répond 429. La limite par adresse empêche d'envoyer des accusés de réception en masse à un tiers ;
- le visiteur est reconnu par une empreinte de son adresse IP (HMAC-SHA256 du réseau /32 en IPv4 ou /64 en IPv6), jamais par l'adresse elle-même ;
- un champ invisible piège les robots ;
- les requêtes sont limitées à 32 Ko, par Next.js comme par l'API ;
- les journaux donnent le nom des champs refusés et le début de l'empreinte, jamais le contenu saisi.

Un CAPTCHA aurait demandé un service tiers et, souvent, un cookie. Les demandes sont traitées une à une, grâce à un verrou PostgreSQL : le volume attendu le permet, et la limite est ainsi toujours comptée juste.

**Tests dans un navigateur, lancés dans Docker.** Playwright vérifie le site dans Chromium, Firefox et WebKit, et axe-core contrôle l'accessibilité. Docker évite d'installer des navigateurs sur la machine.
