# Architecture technique et exploitation

Référence technique du projet. Le périmètre et les points ouverts sont dans la [roadmap](roadmap.md) ; les textes et validations éditoriales dans les [contenus](contenus.md). Les commandes courantes de développement restent dans les README [racine](../README.md), [frontend](../frontend/README.md) et [backend](../backend/README.md).

## Composants et frontières

```mermaid
flowchart LR
    V[Visiteur ou administrateur] --> N[Next.js]
    N --> A[FastAPI]
    A --> P[(PostgreSQL)]
    W[Worker] --> P
    W --> R[Resend ou simulation locale]
```

| Composant | Responsabilité | Source |
|---|---|---|
| Next.js / React / TypeScript | Pages publiques, administration et formulaires transmis côté serveur | `frontend/` |
| FastAPI / Pydantic | Authentification, permissions, validation et services métier | `backend/app/` |
| PostgreSQL / SQLAlchemy / Alembic | Contacts, outbox, comptes, sessions, audit, publications et migrations | `backend/app/models.py`, `backend/migrations/` |
| Volume `editorial-media` | Images éditoriales réencodées, lues uniquement par l’API | `compose.yaml` |
| Worker | E-mails en attente et reprises | `backend/app/worker.py` |
| Docker Compose | Pile locale, migrations avant API/worker ; pile jetable et isolée pour les tests navigateur | `compose.yaml`, `compose.test.yaml` |

Les applications frontend et backend restent développables, testables et déployables indépendamment. Les services métier sont séparés des routes et de la validation.

Next.js détient le jeton technique API ; aucun navigateur n’appelle directement FastAPI. Seul le worker reçoit les clés d’envoi Resend ; l’API reçoit uniquement le secret de signature des webhooks. La clé de chiffrement des facteurs administrateur est réservée à l’API, jamais passée à Next.js ou au worker. Les secrets locaux sont ignorés par Git et exclus des images.

## Décisions structurantes

| Choix retenu | Raison |
|---|---|
| PostgreSQL et migrations versionnées dès le départ | Persistance, validation des évolutions et reprise des données existantes |
| Serveur Next.js comme seul appelant API | Garder les communications privées hors du navigateur ; aucune origine CORS nécessaire |
| Outbox transactionnelle et worker dédié | Enregistrer demande et e-mails ensemble, confirmer sans attendre le fournisseur |
| Pas de Redis, Celery, CMS externe ou moteur de recherche supplémentaire | Couvrir le besoin sans infrastructure inutile |
| Français/anglais avec préfixes de langue et dictionnaires typés | Fonctionnalités équivalentes, textes centralisés et validations explicites |
| Pages institutionnelles statiques, modules de contenu et administration dynamiques | Limiter le coût du rendu tout en actualisant les contenus publiés et les accès privés |
| Futurs contenus éditoriaux en PostgreSQL, rendus sans reconstruction | Publier ou retirer depuis le back-office sans modifier le code |
| Authentification locale, Argon2id, TOTP et sessions révocables | Accès autonome sans fournisseur d’identité externe ni compte par défaut |
| Permissions backend et navigation latérale progressive | Vérifier les droits et n’afficher que les modules livrés |
| POST natif pour traitement privé et déconnexion | Fonctionner sans scripts et abandonner l’état client privé après mutation |
| Accusé de réception sans texte libre saisi | Éviter l’envoi de contenu arbitraire depuis le domaine DOELYS à une adresse tierce |
| Déduplication métier pendant dix minutes | Couvrir double clic et réponse réseau perdue sans empêcher une relance ultérieure |
| Envoi simulé par défaut | Développer et tester sans destinataire réel |
| Stockages distincts pour médias et CV ; quarantaine/ClamAV local au recrutement | Conserver la frontière public/privé et analyser les documents sans tiers |
| Éditeur Tiptap 3 (ProseMirror, MIT) chargé seulement sur la page d’édition ; contenu stocké en blocs JSON DOELYS | Édition riche sans HTML stocké ; schéma strict au collage ; ni le site public ni l’API ne dépendent de la bibliothèque |
| Coloration du code par lowlight/highlight.js, rendue côté serveur | Même grammaire dans l’éditeur et l’article ; classes colorées par nos jetons, sans JavaScript public |

Les règles détaillées des modules futurs, dont les PDF de 5 Mo au maximum, sont dans la roadmap. Toute nouvelle dépendance doit être justifiée, compatible et verrouillée ; aucune fusion en application full-stack n’est prévue.

## Frontend et accessibilité

| Emplacement | Contenu |
|---|---|
| `app/[locale]/` | Pages FR/EN, métadonnées et routes de formulaires |
| `content/` | Dictionnaires publics, institutionnels et administratifs de même structure FR/EN |
| `components/` | Interface publique et administrative ; animations dans `scenes/` |
| `app/globals.css`, `app/styles/` | Jetons Marine & Arctic Blue et styles par partie d’interface |
| `images/` | Trois photos décoratives approuvées, optimisées avec `next/image`, et l’image de partage provisoire |
| `lib/` | Accès API exclusivement serveur, sécurité, navigation et animations |
| `proxy.ts` | Choix initial de la langue |
| `e2e/` | Parcours navigateur et contrôles d’accessibilité |

L’accueil, les pages légales et le contact sont générés à la compilation. Les pages Carrières et les offres individuelles, la liste et les pages des publications, leurs images et le sitemap sont rendus à chaque requête avec des données fraîches, sans reconstruction ni cache partagé. L’administration est rendue à chaque accès, sans cache partagé, avec `noindex` et sans entrée dans le sitemap.

Le menu Entreprise utilise une divulgation native, transformée en accordéon dans le dialogue mobile. Les destinations et profils sociaux sont centralisés. Le sélecteur de langue conserve la page équivalente, y compris le détail d’un contact privé. Le menu compact s’applique jusqu’à 1100 px pour éviter les débordements FR/EN.

Sur la vitrine, le composant `components/language-switch.tsx` reprend le dessin du sélecteur de l’administration : globe identique, code de l’autre langue, bordure fine suivant la couleur du texte. Il est utilisé dans la navigation, dans le footer et, jusqu’à 1100 px avec scripts, dans la barre à côté du bouton de menu et dans le dialogue mobile. Sans scripts, la navigation complète reste affichée avec son propre exemplaire. Chaque page fournit l’adresse de sa traduction (`translatedPath`) ; à défaut, le lien mène à l’accueil de l’autre langue. Les pages de confirmation et de désabonnement newsletter mènent volontairement à cet accueil, pour que leur jeton ne circule dans aucun autre lien.

La V9 reste la référence d’identité, complétée par les compositions et le footer approuvés. Les photos gardent leur ratio, sans retouche ni recadrage ; elles ne représentent pas les véritables bureaux ou collaborateurs de DOELYS. Restovaer reste un produit DOELYS, sans interface inventée.

Les animations partagent une horloge et ne tournent que lorsqu’elles sont visibles. Elles sont arrêtées sous 821 px, en préférence de mouvement réduit ou sur un appareil détecté trop lent ; une image fixe les remplace. La commande utilisateur reste disponible là où les animations sont actives.

Les formulaires fonctionnent sans JavaScript : contact sur une page dédiée, connexion rendue côté serveur, POST natifs pour déconnexion et traitement des contacts. Les pages privées attendent leurs données sans imposer de chargement dépendant des scripts. La 404 sans scripts utilise en production le secours interne du vhost fourni, décrit dans la [procédure de déploiement](#configuration-et-déploiement-de-production) ; le défaut natif Next.js reste suivi dans les [points ouverts](roadmap.md#points-ouverts). `cacheComponents` n’est pas activé : cette option avait perturbé les réponses 404.

## Données, API et sécurité

Le [contrat OpenAPI](api/openapi.json), exporté depuis FastAPI, décrit routes, schémas, champs et codes HTTP ; la version locale interactive est sur <http://localhost:8000/docs>. Mettre l’export à jour avec les évolutions, sans recopier ses schémas dans des tableaux Markdown. Les migrations sont la référence du schéma ; elles restent additives autant que possible et sont vérifiées avec des données antérieures sur une base dédiée.

### Contacts et outbox

1. Next.js transmet demande, jeton technique et adresse du visiteur à `POST /v1/inquiries`.
2. FastAPI enregistre demande et deux e-mails (notification et accusé de réception) dans une transaction.
3. La réception est confirmée dès l’enregistrement, indépendamment du fournisseur.
4. Le worker traite l’outbox et conserve l’état d’envoi.

`inquiries` contient demandes et statut de traitement. `outbox_emails` conserve statut d’envoi, tentatives, prochaine reprise, erreur et identifiant fournisseur. Le traitement administratif d’un contact ne modifie pas son outbox et n’envoie aucun e-mail. La suppression en base d’une demande entraîne celle de ses e-mails ; aucune suppression n’est exposée dans l’interface actuelle.

Une nouvelle réception répond 201 ; un rejeu identique sur tous les champs métier dans les dix minutes répond 200 avec le même identifiant et aucun nouvel e-mail. Une relance ultérieure peut créer une nouvelle demande. La validation refuse champs supplémentaires, données invalides et champ piège rempli. Les limites s’appliquent aux nouvelles demandes par visiteur et par adresse e-mail ; un rejeu ne compte pas.

Next.js prend la dernière valeur de `X-Forwarded-For`, que le proxy doit ajouter correctement. L’adresse IP devient une empreinte HMAC de réseau IPv4 /32 ou IPv6 /64, sans conservation de l’adresse brute. Les limites configurables et exemples d’environnement restent dans le backend.

Les erreurs suivent `{code, fields}`, traduit par le frontend. Les corps API sont limités à 32 Ko ; les refus incluent jeton invalide (401), longueur requise absente (411), taille excessive (413), validation (422), limitation (429) et indisponibilité (503).

### Authentification et sessions

Les tables `admin_users`, `admin_sessions`, `admin_recovery_codes`, `admin_login_buckets` et `admin_audit_events` portent les accès et leur suivi, indépendamment des demandes. Les mots de passe utilisent Argon2id ; les secrets TOTP sont chiffrés ; les jetons de session/CSRF et codes de récupération aléatoires sont uniquement conservés hachés.

Les routes `/v1/admin` exigent le Bearer technique ; les routes authentifiées exigent aussi `X-Admin-Session` et les mutations `X-CSRF-Token`. Next.js construit ces en-têtes sans proxy générique contrôlable par le navigateur. Les réponses privées sont `no-store`. Chaque accès revérifie session, délais, état du compte et permission.

La connexion exige mot de passe et TOTP neuf ou récupération inutilisée. Le refus reste générique : nom inconnu, mauvais mot de passe et mauvais facteur ne sont pas distingués. Le TOTP utilise des pas de 30 secondes, une tolérance d’un pas de part et d’autre et le rejet transactionnel des compteurs déjà utilisés. Un code de récupération n’est consommé qu’une fois et révoque les autres sessions du compte.

Les sessions sont renouvelées à la connexion, révocables et soumises aux délais absolu et d’inactivité. Les limites par nom et empreinte réseau incluent les noms inconnus et sont partagées en PostgreSQL. Aucun compte par défaut ni inscription publique. Les changements de mot de passe, facteur, rôle ou état révoquent toutes les sessions. Le dernier administrateur actif ne peut pas être désactivé ou rétrogradé. L’expiration d’un accès ne supprime pas sa ligne en base : la purge intervient sept jours après la fin effective de l’accès, si elle est activée et qu’aucun gel ne s’y oppose.

Next.js vérifie l’origine exacte des mutations et le CSRF du formulaire, également vérifié par l’API. Les POST natifs de déconnexion et de statut sont bornés à 2 Ko, même sans `Content-Length`. Une panne API ne doit pas être présentée comme une révocation ou modification réussie. Une session déjà expirée peut être effacée localement.

Les cookies sont `HttpOnly`, `SameSite=Strict`, et `Secure` avec préfixe `__Host-` en HTTPS. HTTP exige l’option explicite de développement et une adresse de boucle locale configurée dans `SITE_URL` ; HTTP non local est refusé. Le CSRF peut apparaître dans un formulaire privé, contrairement au mot de passe, secret TOTP et jeton de session. `robots.txt` et `noindex` ne remplacent jamais l’authentification.

### Permissions et traitement des contacts

| Rôle | Domaines autorisés |
|---|---|
| `admin` | Comptes, audit et tous les modules métier, dont la suppression définitive des publications (`publication_deletion`) |
| `editor` | Publications et médias : création, modification, publication, archivage et restauration, sans suppression définitive |
| `marketing` | Abonnés et campagnes |
| `recruiter` | Offres, candidatures et CV |

Audit, contacts, publications et médias disposent actuellement d’écrans métier ; les autres permissions réservent les domaines prévus. La navigation latérale ne présente que les modules livrés et autorisés. Masquer un lien ne remplace pas un contrôle API. Après le contrôle de session, une publication ou une demande inexistante ou supprimée répond par un vrai statut 404 (fichier `not-found.tsx` du segment) ; un visiteur non connecté est d’abord redirigé vers la connexion.

La permission `inquiries`, réservée à `admin`, est nécessaire pour liste, détail et statut, y compris pour un UUID inexistant. La liste est triée par date décroissante puis UUID décroissant, filtrable par statut/type et paginée (20 par défaut, 50 au maximum). Elle n’expose pas le message ; le détail l’ajoute. Aucun DTO n’expose empreinte réseau ou données internes de l’outbox.

Statuts : `new`, `in_progress`, `closed` ; types : `contact`, `quote`. Tous les passages de statut sont permis, y compris la réouverture. Le corps strict contient `status` et `expected_status`. Un verrou de ligne protège le changement ; si le statut courant a changé depuis, répondre 409. Répéter une opération vers le statut déjà courant est sans effet.

Le changement et l’événement `inquiry_status_changed` sont atomiques. L’audit conserve acteur et `target_id` UUID nullable sans nom, adresse, message ni empreinte réseau. Aucun envoi ni changement de l’outbox n’est déclenché. Il n’existe pas de suppression, réponse par e-mail ou export des contacts.

Les refus distinguent authentification (401), permission/CSRF (403), demande absente (404), conflit (409), validation (422) et indisponibilité (503). Les détails exacts des entrées sont dans OpenAPI.

## Publications et médias éditoriaux

Le module utilise des auteurs (personne ou organisation) et catégories administrables, des médias locaux privés et une identité d’article commune aux versions FR/EN. Chaque traduction possède un brouillon versionné et une copie publiée indépendante ; enregistrer un brouillon ne change jamais la version publique. Publier exige une confirmation éditoriale explicite dans la langue choisie, un titre/slug/description, auteur, catégorie traduite, couverture avec alternative, au moins un bloc et une alternative pour chaque image. Un refus répond 422 avec la liste des champs (`title`, `cover_alt`, `blocks.4.alt`…) ; un slug déjà publié ailleurs répond 409 `slug_taken`. L’instantané public conserve aussi les données d’auteur/catégorie : leurs modifications prennent effet après republication. La migration `0007` fait de l’auteur DOELYS une organisation et reporte ce seul type dans ses versions publiées, sans republication ni changement de révision ou de date.

Statut par langue, calculé par l’API : `draft` (jamais publiée ou retirée), `published`, `changed` (brouillon modifié depuis la publication, d’après `published_revision`) et `archived`. Archiver retire toutes les versions publiques et rend la publication non modifiable ; restaurer la repasse en brouillon, brouillons intacts. La suppression définitive n’est possible que pour une publication archivée, avec confirmation, et reste réservée aux administrateurs (permission `publication_deletion`, vérifiée par l’API et par les routes Next.js) ; elle supprime traductions et redirections, journalise l’opération et laisse les images dans la médiathèque. Auteurs et catégories ne sont supprimables que s’ils ne sont référencés par aucun brouillon ni instantané (409 `in_use` sinon). La migration `0006` ajoute ces colonnes et la table `publication_redirects` sans réécrire les contenus existants ; une publication déjà publiée est reprise avec le statut `published`.

Quand une version republiée change de slug, l’ancien est enregistré dans `publication_redirects` (clé langue + slug, suppression en cascade). `GET /v1/editorial/redirects/{langue}/{slug}` renvoie le slug actuel seulement si la cible est publiée : pas de chaîne de redirections, et un slug repris par une publication en ligne n’est plus redirigé. La page Next.js répond alors par une redirection permanente 308, traitée comme une 301 par les moteurs ; ce code est retenu par le responsable.

Les routes privées sous `/v1/admin/editorial` exigent la permission `publications` ou `media`, avec session et CSRF pour les mutations ; la suppression définitive exige en plus `publication_deletion`. Les écritures transmettent une révision attendue et répondent 409 en cas de conflit. Un enregistrement identique au brouillon courant n’incrémente pas la révision ; l’événement `publication_draft_saved` est regroupé par acteur, publication et quart d’heure. La liste privée accepte `q`, `status`, `category` et `locale` ; les archives n’y figurent qu’avec le filtre correspondant. Prévisualisations authentifiées et médias privés restent sans cache et hors indexation. La mise à la une est unique par langue, modifiée dans une transaction ; le retrait d’une traduction conserve son brouillon.

Les lectures `/v1/editorial` gardent le Bearer technique serveur et exposent uniquement les traductions publiées. Liste paginée, recherche et filtre catégorie sont combinables ; les suggestions et liens de traduction n’utilisent que des versions publiques. Les catégories publiques sont dérivées des instantanés publiés. Un média est accessible publiquement seulement s’il est référencé par un instantané publié dans cette langue ; le retrait supprime cet accès s’il n’est plus utilisé ailleurs.

Format de contenu (version 2) : paragraphe et citation contiennent des segments de texte `{text, bold, italic, code, href}` ; les listes ont un niveau et des éléments enrichis ; s’ajoutent titres de niveau 2/3, image, code avec langage et tableau (`caption`, `header_row`, au plus 30 lignes × 8 colonnes, rectangulaire, sans fusion). `href` n’accepte que HTTP(S) sans identifiants ou un chemin local `/…`. Les anciennes formes (`text`, éléments de liste en chaînes, bloc `link`) sont normalisées à la lecture sans réécrire le JSON stocké ; l’éditeur convertit un bloc `link` en paragraphe lié. Clés inconnues, booléens non stricts, HTML et protocoles dangereux sont refusés. Au plus 250 blocs par brouillon.

Les images JPEG/PNG/WebP sont limitées à 5 Mo et 12 mégapixels, décodées puis réencodées en WebP sans métadonnées ; SVG et animations sont refusés. Un volume éditorial est réservé à l’API ; aucun média reçu n’est copié dans `frontend/public`. Pillow assure le décodage et `python-multipart` la réception. Les requêtes éditoriales JSON sont bornées à 512 Ko par l’API et 600 Ko par la route Next.js, les transferts à 5 Mo plus une petite enveloppe multipart ; les limites existantes du contact et de la connexion restent inchangées.

### Espace de rédaction

La page `/{fr,en}/admin/publications/{id}` charge les données côté serveur puis un composant client : barre d’actions collante (langues et statuts, état d’enregistrement annoncé en `aria-live`, aperçu, publication, menu archiver/retirer/supprimer), zone d’écriture et panneau de réglages (statut, adresse, auteur, catégorie, couverture, SEO, liste de contrôle). Sans JavaScript, un message indique que l’éditeur en a besoin. Tiptap, ProseMirror et lowlight ne sont chargés que sur cette page.

- Le navigateur convertit le document de l’éditeur en blocs DOELYS (`lib/editorial-document.ts`, testé par `node --test`) ; l’API reste l’autorité de validation. Seules les marques et nœuds prévus sont conservés : un collage perd scripts, attributs, images distantes ou `data:` et liens dangereux. Les images collées ou déposées passent par l’import habituel.
- Tab n’est jamais capturé ; Alt+Maj+↑/↓ et les boutons de la barre d’outils déplacent un bloc, en alternative à la poignée de glisser-déposer.
- Enregistrement automatique 1,5 s après la dernière modification, au plus tard 10 s après la première, à la perte de focus ou au masquage de l’onglet ; une seule requête à la fois. Un 409 suspend l’enregistrement et propose de recharger ou de conserver sa version après confirmation explicite. Les modifications non enregistrées déclenchent l’avertissement de sortie ; les liens internes attendent l’enregistrement.
- Slug et SEO suivent le titre et la description tant qu’ils n’ont pas été modifiés. Une adresse publiée modifiée est signalée avant republication. Les erreurs de publication s’affichent sous chaque champ.
- Auteurs, catégories, couverture et images se créent ou s’importent dans des dialogues natifs, sans quitter l’éditeur.
- `app/[locale]/admin/editorial/operations/route.ts` reçoit ces opérations en JSON : origine exacte, en-tête `X-CSRF-Token` et session vérifiés à chaque appel, permission `media` pour l’import. Liste et catalogue conservent les formulaires natifs.

### Pages publiques

| Adresse Next.js | Contenu |
|---|---|
| `/{fr,en}/publications` | Publication à la une (première page sans filtre), recherche intégrée `q`, catégories en liens avec `aria-current`, nombre réel de résultats, grille de 3/2/1 colonnes paginée par 12, états vides et indisponibilité |
| `/{fr,en}/publications/{adresse}` | Article publié avec catégorie liée à la liste filtrée, sommaire à partir de trois titres de niveau 2, présentation de l’auteur ou de l’organisation, suggestions associées (même catégorie puis plus récentes, trois au maximum) ; ancienne adresse redirigée en 308 |
| `/{fr,en}/publications/media/{id}` | Image publique transmise depuis l’API, `no-store` |
| `/{fr,en}/admin/publications/{id}/preview` | Prévisualisation privée du brouillon ou de la version publiée |
| `/{fr,en}/admin/editorial/media/{id}` | Image privée, session et permission `media` revérifiées à chaque accès |

Les pages publiques n’appellent que `/v1/editorial` depuis le serveur Next.js. Le texte des blocs est rendu par React sans HTML interprété ni `dangerouslySetInnerHTML` ; un lien n’est produit que pour une adresse HTTP(S) ou un chemin local, même si une valeur stockée échappait à la validation, et un lien externe porte `rel="noopener noreferrer"`. La coloration du code ne garde que les classes `hljs-*` de l’arbre lowlight, rendues en `<span>`. Tableaux et blocs de code défilent dans une région focalisable. Les images éditoriales ne passent pas par l’optimiseur `next/image`, dont le cache conserverait une image après son retrait.

Chaque article déclare son canonical, les `hreflang` des seules traductions publiées (avec `x-default` vers le français s’il existe, sinon vers la seule version publiée), les métadonnées Open Graph de type article et des données structurées `Article` et `BreadcrumbList` dont le caractère `<` est échappé ; l’auteur y est une `Person` ou une `Organization` selon son type (voir [référencement](#référencement-partage-et-accessibilité--lot-75)). Les recherches, filtres et pages suivantes restent accessibles mais portent `noindex, follow`. Sans traduction publiée, le lien de langue mène à la liste de l’autre langue avec `?translation=missing`, qui affiche une indication.

Le sitemap ajoute les traductions publiées lues dans `GET /v1/editorial/sitemap` (identifiant, langue, adresse et date de l’instantané, 10 000 entrées au maximum), regroupées par identité pour leurs alternatives linguistiques. Si l’API est indisponible, il conserve les pages fixes. Brouillons, prévisualisations, médias et administration n’y figurent jamais.

Les schémas détaillés sont générés dans OpenAPI et les contrats sont vérifiés par les tests locaux. Aucune publication ou identité d’auteur fictive n’est ajoutée aux données publiques par défaut.

## Newsletter, campagnes et événements e-mail

La migration additive `0008` crée abonnés, compteurs de demandes, campagnes FR/EN et événements de livraison. Elle généralise l’outbox sans remplacer les anciens identifiants, références de contact, statuts, tentatives ni identifiants fournisseur. `0009` ajoute une copie du contenu de chaque e-mail de test ; les tests déjà présents reprennent la version disponible au moment de la migration, leur contenu historique exact ne pouvant pas être reconstitué.

Les adresses sont nettoyées puis intégralement mises en minuscules, avec unicité PostgreSQL, sans équivalence propre à un fournisseur. Chaque demande exige consentement explicite et version connue, enregistre langue/date/empreinte réseau et reçoit la même réponse 202 pour éviter de révéler l’existence d’un abonné. Limite réseau configurable (5 demandes par heure par défaut, 100 dans Compose local) et au plus une confirmation par adresse en dix minutes, sous verrou transactionnel. États : `pending`, `active`, `unsubscribed`, `suppressed` ; seul `active` dans la langue choisie est éligible. Une réinscription exige de nouveau consentement et confirmation ; une adresse exclue par rebond/plainte reste exclue.

Les jetons aléatoires de 32 octets sont hachés SHA-256. La confirmation est à usage unique et expire après 48 heures. Son GET affiche seulement la page ; un POST explicite active l’abonnement. Le secret nécessaire à l’e-mail reste temporairement dans l’outbox, puis est effacé après acceptation ou exclusion de l’envoi. Le worker ignore les confirmations expirées. Le désabonnement est idempotent, sans compte, avec jeton par destinataire de campagne, conservé haché et révocable par effacement de l’abonné ; il reste valable pour permettre le retrait ultérieur. Les e-mails comportent lien visible et en-têtes `List-Unsubscribe` / `List-Unsubscribe-Post` ; le GET de `one-click` demande confirmation, son POST désabonne directement. Les pages personnelles sont sans cache, sans référent et hors indexation/sitemap. Next.js masque ces chemins et les arguments des Server Functions dans ses journaux de développement ; le futur proxy devra également masquer leurs paramètres.

Les comptes `admin` et `marketing` accèdent aux abonnés et campagnes avec `newsletter`. L’effacement définitif d’un abonné et la suppression d’une campagne en brouillon exigent en plus `newsletter_deletion`, réservée aux administrateurs. Les mutations exigent session, origine exacte et CSRF ; les écritures de campagne vérifient la révision attendue (409 si conflit). Les réponses privées n’exposent ni jetons, ni empreintes réseau. Le journal conserve acteur et identifiant, sans adresse ou contenu d’e-mail.

Chaque campagne possède deux versions activables séparément, composées avec les blocs éditoriaux validés. Aperçu HTML/texte et envois utilisent le même rendu avec texte échappé, liens validés et images de la médiathèque ; aucun HTML libre, pixel de suivi ou automatisation supplémentaire. L’aperçu utilise un iframe isolé sans scripts et des images authentifiées. Le rôle communication choisit des images existantes ; leur import exige `media`. Un e-mail de test est préfixé `[TEST]`, destiné à une seule adresse explicitement saisie et limité à dix demandes par campagne et par heure. Sa copie figée empêche les modifications du brouillon de changer l’envoi, ses reprises ou les images rendues publiques. Les images référencées par un brouillon, une copie programmée ou un test ne sont pas supprimables ; un test antérieur ne rend jamais publiques les nouvelles images d’un brouillon.

Dans l’éditeur FR/EN, objet et texte d’aperçu sont normalisés à la saisie et au collage : les séquences de caractères de contrôle C0/C1, DEL et séparateurs de ligne Unicode deviennent une espace. Les espaces ordinaires, accents, espaces insécables, écritures non latines et caractères de composition Unicode sont conservés sans translittération ni suppression globale des caractères invisibles. Le texte d’aperçu peut être vide. L’API conserve sa validation stricte des contrôles ASCII, sa limite de 200 caractères et les protections du transport contre l’injection d’en-têtes ; une requête directe contenant CR/LF ou une tabulation reste refusée.

Une réponse 422 suspend les nouvelles sauvegardes du même document sérialisé, y compris les déclenchements par perte de focus, changement de visibilité ou demandes déjà en attente. Une modification permet un nouvel essai ; les erreurs transitoires conservent les reprises progressives. Le contenu saisi reste en mémoire. Les chemins de validation `fr.content.*`/`en.content.*` sont associés aux champs visibles, avec `aria-invalid`, message explicite FR/EN et description accessible ; les erreurs disparaissent après correction et sauvegarde. Aucun changement de modèle métier, de transport ou de données existantes n’est nécessaire.

La programmation exige une confirmation explicite, un objet et du contenu valides pour chaque langue activée, avec alternatives d’images. La date doit préciser son fuseau, ne pas être passée et se situer au plus un an à l’avance ; l’interface utilise l’heure de Paris. Les copies sont figées jusqu’à déprogrammation. Le worker sélectionne les abonnés actifs au lancement, crée une ligne et un jeton par destinataire (contrainte unique campagne/abonné), puis revérifie état et langue juste avant envoi. États : `draft`, `scheduled`, `sending`, `paused`, `sent`, `cancelled` ; pause/reprise conservent copies et destinataires, annuler exclut les envois en attente. Un appel déjà transmis au transport ne peut pas être rappelé.

Les messages transactionnels restent prioritaires (priorité 0, campagnes 1). Le worker utilise `FOR UPDATE SKIP LOCKED`, une clé d’idempotence par ligne, des reprises exponentielles bornées et une pause entre destinataires (600 ms par défaut). Un 429 respecte `Retry-After` sans consommer une tentative. L’outbox ajoute `skipped` et `cancelled` à `pending`, `sent`, `failed`. Le suivi distingue accepté (`sent`), remis (`delivered`), échoué, exclu, annulé, rebond et plainte ; une campagne terminée n’implique pas que tous ses e-mails ont été remis. Après interruption au-delà de la fenêtre d’idempotence fournisseur, aucune absence de doublon ne peut être garantie.

Next.js relaie les événements bruts de `/webhooks/resend` vers l’API ; celle-ci vérifie HMAC Svix, identifiant et horodatage (tolérance de cinq minutes), puis déduplique en base. Sans `RESEND_WEBHOOK_SECRET`, elle refuse les événements (503). Remise, échec, rebond et plainte sont pris en compte ; rebond/plainte excluent l’adresse et les messages en attente. Les événements sans correspondance locale ne conservent que leurs identifiants, type et dates pour un rapprochement ultérieur, jamais leur corps personnel. Configuration Resend externe et envoi réel restent hors de la recette locale. Contrats détaillés : [OpenAPI](api/openapi.json). Corps de campagne : 512 Ko dans l’API, 600 Ko dans Next.js ; événements : 64 Ko. Les limites des contacts et petits formulaires ne changent pas.

Les formulaires de confirmation/désabonnement passent par `/{fr,en}/newsletter/submit`, avec lecture bornée à 2 Ko. Ils fonctionnent avec ou sans scripts. Une origine externe est refusée ; lorsque `no-referrer` rend l’origine d’une soumission native opaque, seuls les en-têtes navigateur indiquant une navigation depuis la même origine sont acceptés. Après POST natif, une redirection affiche un résultat sans propager le jeton ; ce résultat est un simple message d’interface et ne constitue jamais une preuve de consentement. Seule la base conserve l’état réel de l’abonnement.

## Offres et Carrières — lot 5.1

Le module ajoute uniquement `job_offers`, `job_translations` et un paramètre singleton `career_settings` par migration additive. Une offre possède une identité commune, une révision globale pour les écritures concurrentes, puis un brouillon et une copie publiée indépendants pour chaque langue. Intitulé, adresse, localisation, contrat et domaine sont des textes localisés ; description, missions et compétences utilisent les blocs éditoriaux existants, sans image ni import de fichier. L’éditeur propose les contrats CDI, CDD, Stage, Alternance et Freelance, traduits selon la langue du contenu, ainsi qu’Autre avec saisie libre. Les valeurs existantes sont conservées sans migration. Aucun catalogue de métiers ou d’offres fictives n’est prérempli.

Contrat : `/v1/admin/careers/offers` (liste/recherche/filtres et création), `/offers/{id}` (lecture et suppression d’une archive), `/offers/{id}/{locale}` (enregistrement), `/offers/{id}/{locale}/publish`, `/offers/{id}/{locale}/preview` et `/offers/{id}/{close,archive,restore}`. Les écritures exigent révision attendue, session et CSRF ; publication et changements d’état demandent une confirmation explicite. `careers` autorise administrateur et recruteur ; `career_deletion`, réservée à l’administrateur, autorise la suppression définitive d’une archive. Les erreurs suivent les contrats existants : 401/403/404/409/413/422/503. JSON borné à 512 Ko dans l’API et 600 Ko dans Next.js.

Enregistrer un brouillon ne modifie pas le public. Publier une langue exige l’approbation de cette version et tous les champs ainsi que les trois sections renseignés. Clôturer ou archiver retire toutes les versions du public, sans perdre les brouillons ; restaurer une archive revient au brouillon. Une nouvelle publication explicite peut rouvrir une offre clôturée. Les lectures serveur `/v1/careers/{locale}/offers`, `/offers/{slug}` et `/v1/careers/sitemap` exposent seulement les copies publiées d’offres ouvertes ; les anciennes adresses et offres retirées répondent 404. Aperçus, brouillons et administration restent authentifiés, sans cache et hors indexation.

`GET/PUT /v1/admin/careers/settings` gère le réglage de candidature spontanée, désactivé par défaut. Son activation devient disponible avec le formulaire du lot 5.2. Les pages FR/EN et le sitemap sont actualisés sans reconstruction. Une offre publiée ne déclare qu’un `BreadcrumbList` : `JobPosting` attend des données que le modèle ne contient pas encore (voir [référencement](#référencement-partage-et-accessibilité--lot-75)).

## Réception des candidatures — lot 5.2

La migration additive `0011` crée `job_applications` et `application_attempts`. Chaque candidature conserve langue, champs du formulaire, statut initial `received`, type ciblé/spontané, version et date de prise de connaissance de la notice, ainsi qu’une clé UUID de CV indépendante et son empreinte/taille. Une candidature ciblée conserve l’identité et le titre de l’offre reçue ; supprimer ensuite l’offre met seulement sa clé étrangère à NULL et conserve ce contexte. Le suivi administratif et les notifications sont ajoutés par `0012`, ci-dessous ; aucune analyse de CV n’est réalisée.

Contrats : `GET /v1/careers/{locale}/application-target?offer_id=...`, `POST /v1/careers/applications` en multipart et `GET /v1/admin/careers/applications/{id}/cv`. Le frontend relaie la soumission par `/{locale}/applications/submit`, avec contrôle exact de l’origine et lecture bornée à 5 Mio + 64 Kio. Les limites des autres routes restent inchangées. Le backend exige toujours le jeton technique serveur ; les documents exigent aussi une session avec permission `careers` (administrateur/recruteur). Le relais privé `/{locale}/admin/offers/documents/{id}` conserve ces contrôles. Aucune URL publique ne sert les CV ; réponses de téléchargement en pièce jointe `cv.pdf`, sans cache, avec `nosniff` et `sandbox`.

Le formulaire commun `/fr/candidature` / `/en/apply` fonctionne avec et sans scripts, sans compte, avec erreurs de champ et confirmation de réception. Il reste hors sitemap et indexation. La disponibilité est revérifiée au dépôt puis sous verrou après le contrôle du document : une clôture, un archivage, un retrait de traduction ou la désactivation du spontané intervenus pendant l’envoi refusent l’enregistrement. Le jeton UUID de soumission et une empreinte HMAC des données/document permettent de rejouer une soumission identique sans créer de doublon ; un contenu différent sous ce même identifiant est refusé. Un résultat dans l’URL après soumission native est uniquement un message d’interface, jamais une preuve d’enregistrement.

Les tentatives sont limitées par fenêtres horaires UTC : cinq par réseau et par adresse e-mail, 120 globalement par défaut (`APPLICATIONS_PER_HOUR`, `APPLICATIONS_GLOBAL_PER_HOUR`). Les clés de compteur sont hachées par HMAC ; aucune IP brute n’est stockée et les compteurs de plus d’un jour sont nettoyés. Les tentatives invalides consomment la limite réseau ; les CV refusés consomment aussi la limite e-mail après validation du formulaire. Deux analyses simultanées au maximum par processus API et une réserve de 128 Mio libres sur le stockage bornent les dépôts ; saturation ou stockage insuffisant répondent 503 sans confirmation. Le honeypot, les bornes multipart, la taille et la validation serveur complètent cette protection. Les logs ne contiennent ni contenu du formulaire, ni nom original du fichier, ni rapport détaillé du parseur/antivirus.

Le volume `application-files`, monté uniquement dans l’API, sépare `quarantine/` et `documents/` de la médiathèque. Noms UUID non prédictibles, fichiers mode 0600 et répertoires 0700. Extension, type MIME, signature et fin PDF sont vérifiés. [pypdf](https://pypi.org/project/pypdf/7.3.0/) examine strictement la structure dans un processus limité à 384 Mio et quatre secondes CPU (huit secondes murales), avec bornes sur pages, objets et données décompressées. Les documents chiffrés, pièces embarquées, formulaires, scripts/actions actives et protocoles de liens dangereux sont refusés ; aucun texte candidat n’est extrait.

Le service local ClamAV utilise l’image officielle versionnée et un volume de signatures persistant. Il communique uniquement avec l’API sur le réseau `recruitment-scan`, sans port publié ni partage des CV. Le protocole [INSTREAM](https://docs.clamav.net/manual/Usage/ClamdProtocol.html) évite de transmettre le nom original. Seule une réponse explicite « OK » permet la suite ; panne, dépassement ou réponse inconnue refusent le dépôt (503), une détection répond 422. FreshClam actualise les signatures ; prévoir les ressources indiquées dans la [documentation officielle](https://docs.clamav.net/manual/Installing/Docker.html), puis surveiller service et fraîcheur des signatures avant production.

Le fichier validé est déplacé atomiquement avant la transaction d’insertion ; tout échec connu retire les copies préparées. Pour les interruptions brutales, une réconciliation opérateur retire uniquement les fichiers UUID sans référence de plus de 24 heures et reprend les effacements marqués `deleting`. Aucun nettoyage automatique des candidatures ni durée de conservation n’est inventé : `erase_after` reste NULL en attendant la politique validée. Les suppressions opérateur sont reprises après interruption grâce au marquage préalable, qui bloque le téléchargement.

```powershell
docker compose exec api python -m app.application_storage cleanup
# Seulement après décision d’effacement explicite, remplacer UUID par l’identifiant concerné :
docker compose exec api python -m app.application_storage erase --id UUID --confirm
```

Avant production, valider la notice, la base juridique, les durées selon le devenir du dossier, les coordonnées d’exercice des droits, la gestion d’une éventuelle CVthèque, le chiffrement et la purge des sauvegardes ainsi que les destinataires autorisés. Les nouveaux textes restent des propositions pour la recette locale. La prise de connaissance obligatoire n’est ni un consentement marketing ni un accord à conserver le dossier indéfiniment.

## Suivi administratif du recrutement — lot 5.3

La migration additive `0012` préserve les candidatures et les CV, ajoute une révision et une date de modification, les tables `application_notes` et `application_status_events`, ainsi qu’une référence de candidature dans l’outbox. Les dossiers existants reçoivent uniquement un événement initial à leur date de réception, sans e-mail rétroactif. Statuts : `received`, `reviewing`, `shortlisted`, `interview`, `selected`, `rejected`.

Les interfaces `/{locale}/admin/applications` et `/{locale}/admin/applications/{id}` réutilisent la navigation et les composants administratifs. Les routes API privées sous `/v1/admin/careers/applications` permettent liste, fiche, changement de statut, ajout de note et effacement ; leurs schémas sont dans [OpenAPI](api/openapi.json). Administrateurs et recruteurs disposent de `careers` pour lire et suivre les dossiers. Seuls les administrateurs disposent de `application_deletion`. Les contrôles sont appliqués par l’API et par le relais Next.js ; session, origine exacte et CSRF restent exigés pour les mutations. Les CV utilisent le téléchargement privé existant, jamais une URL publique.

Recherche par prénom, nom, nom complet ou e-mail, filtres par offre d’origine, type et statut, pagination de 20 résultats. Les compteurs respectent recherche/offre/type avant le filtre de statut. Les réponses privées ne contiennent ni clé de stockage, ni empreinte du CV, ni empreinte de soumission. Les notes sont du texte libre borné à 4 000 caractères, affiché échappé ; elles restent réservées aux personnes autorisées. Statuts et ajouts de notes verrouillent le dossier et vérifient sa révision ; une modification concurrente répond 409. L’historique conserve ancien/nouveau statut, auteur et date, sans copie des notes dans l’audit général. Les journaux d’accès API retirent les paramètres des URL ; les journaux Next.js de développement excluent les requêtes à paramètres et les routes administratives, pour éviter de conserver les recherches personnelles.

La réception valide insère dossier, événement initial et deux messages d’outbox dans une seule transaction. Une contrainte unique `(application_id, kind)` et le rejeu de soumission évitent la création de notifications en double. Les changements de statut et notes ne mettent aucun message en file. Le worker existant traite `application_acknowledgement` dans la langue reçue et `application_notification` avec lien vers la fiche protégée. Il n’envoie ni contenu candidat dans la notification interne, ni CV en pièce jointe. `RECRUITMENT_NOTIFICATION_EMAIL` configure le destinataire de la notification ; vide, il reprend `NOTIFICATION_EMAIL`. Depuis le lot 7.6.1, les réponses vont à `EMAIL_REPLY_TO_RECRUITMENT` (voir [Modèles d’e-mails](#modèles-de-mails--lot-761)). `EMAIL_BACKEND=log` et les captures privées locales restent en place. Les reprises et clés d’idempotence sont celles de l’outbox existante ; une acceptation fournisseur n’est pas une preuve de remise. Les erreurs fournisseur des messages de candidature ne conservent que la classe d’exception, sans données personnelles.

L’effacement administratif exige confirmation explicite et révision courante. Il réutilise le marquage `deleting`, qui bloque le CV et les modifications avant suppression du fichier, puis du dossier, de ses notes et de son historique. Les lignes d’outbox conservées sont supprimées dès le marquage. Le verrouillage suit l’ordre outbox puis dossier, comme le worker : un envoi déjà commencé peut se terminer avant le marquage, mais aucun nouvel envoi ne démarre ensuite. Un e-mail déjà transmis ne peut pas être rappelé. En cas d’échec du stockage, la réponse `erasure_pending` invite l’administrateur à reprendre l’effacement ; la réconciliation opérateur existante peut aussi le terminer. Le statut `rejected` ouvre une clôture individuelle ; une réouverture efface son ancrage. La règle des douze mois et sa condition de justification sont décrites dans le cycle de vie ci-dessous.

## Cadre de l’administration — lot 6.2

`app/[locale]/admin/layout.tsx` lit la session, mémoïsée pour la requête et partagée avec la page. Avec une session valide, il affiche le cadre de `components/admin/shell/` ; sinon (connexion, API indisponible), il garde le cadre simple. Les pages conservent leurs propres contrôles de session, de permission, d’erreur et de 404 : le cadre ne remplace aucun contrôle API.

- **Navigation :** décrite une seule fois dans `sections.ts`. Chaque entrée porte la permission déjà exigée par l’API ; les groupes vides sont retirés et aucun module non livré n’est listé.
- **Rubrique active et fil d’Ariane :** dérivés de l’adresse (chemin et paramètre `tab` des médias), avec les niveaux détail et aperçu.
- **Préférence de la barre réduite :** cookie fonctionnel `doelys-admin-sidebar` (`collapsed` ou `expanded`, un an, `SameSite=Strict`, `Secure` en HTTPS). Il ne contient aucune donnée de compte et reste lisible par script ; le serveur le lit pour éviter un changement de mise en page au chargement.
- **Infobulles :** en position fixe, pour ne pas être rognées par la barre. Elles suivent survol et focus et se ferment avec Échap. Elles sont masquées aux technologies d’assistance, car le libellé reste dans le nom accessible du lien.
- **Petits écrans :** sous 900 px, la navigation passe dans un `<dialog>` modal natif : focus contenu, Échap, fond cliquable et retour du focus au bouton.
- **Menu de profil :** divulgation native `<details>`, donc utilisable sans scripts. La déconnexion reste un POST vers `/{locale}/admin/logout` avec jeton CSRF.
- **Styles :** les variables graphiques de l’administration (`--admin-*` : barre latérale, rubrique active, bordures, ombres, rayons, hauteur d’en-tête) sont centralisées sur `.admin-shell` dans `app/styles/admin.css`. Les icônes sont des SVG internes, sans dépendance.

## Tableau de bord — lot 6.3

`GET /v1/admin/dashboard?days=7|30|90` (session obligatoire, `no-store`, 422 pour une autre durée) renvoie en une requête les dates de la période, les indicateurs, les séries quotidiennes, les éléments à traiter et l’activité récente. Le service `app/services/dashboard.py` agrège en SQL, dans une seule transaction en lecture.

- **Permissions :** chaque bloc n’est calculé que si le rôle a la permission du module (`inquiries`, `publications`, `newsletter`, `careers`). Un bloc non autorisé est absent de la réponse : le frontend ne masque rien qu’il aurait reçu.
- **Jours :** regroupement par jour civil Europe/Paris (`timezone('Europe/Paris', …)::date`). Les jours sans activité sont complétés à zéro côté serveur. La période précédente, de même durée, sert aux comparaisons.
- **Règles de calcul :**
  - Demandes : date de réception ; « à traiter » = statut `new`.
  - Candidatures : seulement les dossiers dont le CV est sain (`document_state = clean`) ; « à traiter » = statut `received`.
  - Publications : une publication en ligne (publiée, non archivée) compte à la date de la première publication de ses traductions. Les brouillons suivent le filtre de la liste éditoriale.
  - Abonnés : actifs pour le total, date de confirmation pour les nouveaux abonnements.
  - Offres : offres ouvertes actuellement, sans variation, car `published_at` est réinitialisé à chaque republication.
- **Activité récente :** au plus cinq éléments par source, lus dans les tables des modules (aucun journal supplémentaire), fusionnés puis triés par date décroissante ; les cinq premiers sont renvoyés. L’adresse d’un abonné n’apparaît que pour un rôle disposant de la permission `newsletter`.
- **Frontend :** `app/[locale]/admin/page.tsx` (serveur) lit le paramètre `period` (valeur inconnue → 7 jours) et compose les blocs de `components/admin/dashboard/`.
  - Sélecteur de période : menu `<details>` à liens, utilisable sans scripts.
  - Graphique : seul composant client, en SVG interne, sans dépendance.
    - Courbes monotones, sans dépassement sous zéro ; une seule échelle.
    - Légende à boutons `aria-pressed`, seule légende du graphique. Un clic affiche ou masque une série ; un double-clic, Maj + clic ou Maj + Entrée l’isole ou réaffiche toutes les séries. Maj + Entrée est lu sur la touche, car un clic clavier ne transmet pas Maj dans tous les navigateurs.
    - L’échelle suit les séries visibles. Infobulle de survol et parcours au clavier annoncé par une région `aria-live`.
    - Tableau des données dans un `<details>`.
  - Actions rapides : elles réutilisent les formulaires de création existants (CSRF, permissions API).
- **Disposition :** sur ordinateur, graphique et activité récente partagent la hauteur de la rangée (`align-items: stretch`) ; un tableau de données ouvert n’allonge que le graphique (`:has(.activity-table[open])`).
- **Couleurs par module :** `--admin-module-*` (relations, contenus, communication, recrutement) sur `.admin-shell`, repris par les cartes, « À traiter », l’activité récente et les séries (`--admin-series-*`). Palette sans vert (bleu, violet, rose, orange). Les textes secondaires du tableau de bord utilisent `--admin-text-secondary` (6,5:1 sur blanc). Elle a été vérifiée pour la distinction en vision des couleurs altérée et un contraste d’au moins 3:1 sur blanc ; la légende et le tableau évitent de reposer sur la couleur seule.
- **Compte et sécurité :** `/admin/account` regroupe compte, session, déconnexion et déconnexion de toutes les sessions. `/admin/security` affiche le journal d’audit, avec un refus explicite sans la permission `audit`. Les erreurs de déconnexion (`forbidden`, `logoutError`) renvoient vers `/admin/account`.

## Interfaces harmonisées — lot 6.4

Les briques communes des pages de gestion sont dans `components/admin/ui.tsx` (rendu serveur) et `components/admin/ui-client.tsx` (comportements clients). Leurs styles sont dans `app/styles/admin-ui.css`, importé après les autres feuilles et limité au cadre connecté (`.admin-app`) : le site public et la connexion gardent leurs styles.

- **Composants serveur :** `AdminPageHeader` (titre, introduction, retour, actions en haut à droite), `AdminTable` (région focalisable qui défile horizontalement, positionnée pour contenir les textes masqués des en-têtes), `AdminEmpty`, `AdminPagination` (masquée sur une seule page) et `AdminCount`.
- **Menu d’actions par ligne :** `AdminRowMenu`, divulgation native utilisable sans scripts. Avec scripts, le panneau est placé en position fixe contre le bouton (au-dessus s’il manque de place), pour ne pas être rogné par un tableau défilant ; il suit son bouton pendant le défilement. Échap, un clic extérieur ou un redimensionnement le ferment.
- **Confirmations :** `AdminConfirmAction` ouvre le `Dialog` natif existant, rendu dans `document.body`, autour du formulaire serveur inchangé (CSRF, permissions, révision) ; un bouton `data-dialog-close` annule et le focus revient au bouton du menu. Sans scripts, le même formulaire se déplie dans le menu. Les fenêtres des espaces de rédaction et des abonnés gardent `ConfirmDialog`, avec le même style.
- **Création :** les boutons existants (`EditorialForm`, `CreateCampaign`, `CreateOffer`) sont placés dans l’en-tête. Les formulaires d’auteur, de catégorie et d’import d’image s’ouvrent dans un panneau `<details>` (`AdminProfileMenu` réutilisé), sans dépendance.
- **Statuts :** les classes existantes (`status-*`, `campaign-*`, `subscriber-*`, `inquiry-*`) reçoivent un repère de forme en `::before` : rond vide, demi-rond, losange, coche, pause, tiret ou carré. Les candidatures gardent leur badge à repère.
- **Géométrie commune :** rayon 8 px pour boutons, champs et menus, 14 px pour panneaux et tableaux ; boutons de 44 px (48 px en en-tête) ; bordure des champs à 3:1 ; textes secondaires en `--admin-text-secondary`. Les anciens styles publics (`.button` en pilule, `.section-title`) sont neutralisés dans le cadre connecté.
- **Tests :** les suites de bout en bout ciblent les lignes par rôle (`row`) et ouvrent le menu `.admin-row-menu > summary` avant une action de ligne.

## Sécurité et confidentialité — lot 7.3

Références : [OWASP ASVS 5.0](https://asvs.owasp.org/), [OWASP Top 10:2025](https://top10.owasp.org/2025/) et [journalisation OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html). Une revue de code, des avis de dépendances et des tests locaux ne constituent ni certification ASVS, ni garantie de sécurité complète, ni validation juridique.

- Les logs de validation conservent uniquement le nombre d’erreurs, jamais les noms de champs fournis par un appelant. Les événements d’accès API restent disponibles, sans chaîne de requête. Les erreurs internes traitées avant de remonter au serveur ASGI rendent une réponse générique et ne journalisent que leur classe. Les relais frontend ne journalisent ni corps d’erreur ni objets d’exception. Les événements d’authentification continuent d’être enregistrés dans l’audit.
- Pour tous les types d’e-mail, `outbox_emails.last_error` conserve uniquement la classe d’exception. Les détails d’un fournisseur peuvent contenir des adresses ou d’autres données personnelles. Cette correction ne purge pas les éventuelles anciennes erreurs ou les anciens journaux ; leur traitement exige la politique de conservation approuvée.
- La limite horaire des contacts compare les adresses sans tenir compte de la casse, comme les compteurs de candidature. L’adresse enregistrée et transmise ainsi que la déduplication métier restent inchangées. Aucun traitement propre à un fournisseur (points, suffixes `+`, etc.) n’est ajouté.
- `cryptography` est verrouillé sur 50.0.2 après l’[avis PKCS#7](https://github.com/pyca/cryptography/security/advisories/GHSA-g6cj-pr64-35w5). L’application utilise Fernet, sans chemin de déchiffrement PKCS#7 exposé ; l’avis de dépendance ne prouvait donc pas une exploitation du parcours administrateur. Les jetons Fernet antérieurs restent lisibles ; ne pas régénérer la clé administrateur pour cette mise à jour.

### Traitements et conservation effective

| Traitement | Données et finalité | Accès et effacement | Durée et point de départ |
|---|---|---|---|
| Contacts | Identité, e-mail, message, type, langue, réception, statut et empreinte réseau ; réponse et anti-abus | Administrateur ; purge des demandes clôturées et cascade outbox | 12 mois calendaires depuis la dernière transition vers `closed` ; réouverture : date remise à NULL |
| Newsletter | Adresse, langue, consentement, état, dates et empreintes ; double confirmation et campagnes | Administrateur/communication ; suppression du profil, jetons et outbox, sous réserve d’un gel | Non confirmé : 30 jours depuis la dernière demande (`consent_at`) ; actif : jusqu’au désabonnement ; profil désabonné/bloqué minimisé au prochain nettoyage |
| Candidatures | Identité, coordonnées, motivation, liens, CV privé, notes et historique ; recrutement | Administrateur/recruteur ; effacement administrateur ou purge, avec CV et dépendances ; reprise après interruption | Non retenue : 12 mois calendaires après la dernière transition vers `rejected`, sous réserve d’une finalité et d’une base juridique approuvées ; active ou retenue : aucune suppression automatique sous cette règle |
| Sessions | Jetons hachés, utilisateur, dates, révocation ; accès administratif | API et opérateur ; compte et récupération préservés | 7 jours depuis le minimum de l’expiration absolue, du dernier accès + délai d’inactivité, et de la révocation si présente |
| Audit | Acteur, action, ressource et date ; traçabilité sans messages/notes | Administrateurs/opérateur ; gel possible | 12 mois calendaires depuis l’événement |
| Historique transactionnel | Outbox et événements de remise ; exploitation des envois | Worker/opérateur ; cascade respectée, messages en attente préservés | 90 jours depuis `completed_at` (envoi, échec définitif, annulation ou exclusion) ; événements fournisseur : 90 jours depuis réception |
| Journaux d’accès | Méthode, chemin sans paramètres, informations de connexion et statut ; sécurité | Opérateurs ; fichiers privés journaliers UTC | 30 jours depuis la fermeture du segment journalier UTC ; gel global ou fichier |
| Captures locales | Messages simulés et liens ; recette locale | Worker/opérateur ; fichiers 0600, jamais de CV joint | 24 heures depuis l’écriture (mtime) ; gel de la capture, de l’e-mail ou du dossier lié |
| Sauvegardes | Copies base, fichiers privés et clés nécessaires à la restauration | Opérateurs habilités ; infrastructure de production à définir | 30 jours depuis la création ; obligation/litige : copie isolée et gel documenté, sans prolonger toutes les sauvegardes |

Les paramètres sont centralisés dans `RetentionSettings` et leurs variables `RETENTION_*` sont documentées dans `backend/.env.example`. Les mois sont calendaires (fin de mois ramenée au dernier jour valide), les jours/heures sont des durées en UTC. Une donnée devient éligible strictement après l’échéance ; le nettoyage horaire peut ajouter jusqu’à une heure de délai opérationnel. Modifier une durée impose de revoir les textes FR/EN et de refaire une simulation avant activation. Les comptes eux-mêmes ne sont pas supprimés automatiquement ; les compteurs anti-abus gardent leur fenêtre technique d’un jour, et la préférence de navigation une durée d’un an.

### Cycle de vie et commandes opérateur

La migration additive `0013` ne supprime aucune donnée. Elle ajoute `closed_at` aux contacts/candidatures et `completed_at` à l’outbox ; seul `sent_at` est repris lorsqu’il existe pour un envoi terminé. Les anciennes clôtures ou fins de traitement inconnues restent NULL et sont comptées comme non datées dans la simulation. Leur traitement nécessite une vérification opérateur de la date réelle ; ne pas utiliser réception ou dernière modification comme clôture supposée. `erase_after` est préservé pour les anciens outils opérateur et ne remplace ni le contrôle du statut ni le gel de conservation.

Les purges destructives sont désactivées par défaut et explicitement dans Compose de développement. Le worker appelle le service central chaque heure uniquement si `RETENTION_PURGE_ENABLED=true`. Un échec est journalisé par classe d’exception, sans données personnelles ; la reprise du prochain passage est idempotente. Il faut conserver le même `ADMIN_IDLE_MINUTES` dans API, worker et commandes opérateur pour le calcul des sessions expirées. Le worker ne charge jamais le fichier de clé administrateur.

Simulation locale en lecture seule, sans donnée personnelle dans la sortie ; `--include-ids` ajoute uniquement les identifiants opaques et noms de fichiers internes :

```powershell
docker compose exec -T worker python -m app.retention run --include-ids
```

Le résultat distingue éligibles, protégés, effacés, candidatures sans justification approuvée et lignes non datées. La simulation ne modifie ni base, ni fichiers, ni liste d’opposition. Les traitements effectifs prennent un verrou de conservation et revérifient statut/échéance avant effacement. Les gels protègent aussi les dépendances : un e-mail gelé empêche l’effacement en cascade de son dossier ; un dossier gelé protège son historique transactionnel et les captures encore identifiables.

Pour un environnement autorisé uniquement, après simulation et examen des gels, l’exécution exige deux opt-ins : variable activée et `run --apply --confirm`. Ne pas exécuter cette commande sur les données de développement. La purge des candidatures non retenues exige en plus `RETENTION_REJECTED_BASIS_REFERENCE`, référence restreinte d’une décision approuvant finalité et base juridique : la durée de douze mois est validée, cette justification reste ouverte.

Les obligations de conservation et litiges sont enregistrés via le même outil, réservé à l’opérateur local. La référence doit désigner un dossier restreint, sans nom ni autre donnée personnelle. Un gel par cible ou par catégorie bloque les purges et les effacements manuels exposés pour abonnés/candidatures (409 `retention_hold`). Un gel ne peut pas restaurer des éléments déjà effacés : le poser avant toute suppression.

```powershell
docker compose exec -T worker python -m app.retention hold --scope application --target "UUID-DU-DOSSIER" --reference "DOSSIER-JURIDIQUE-42" --confirm
docker compose exec -T worker python -m app.retention hold --scope audit --reference "OBLIGATION-42" --confirm
docker compose exec -T worker python -m app.retention release --hold-id "UUID-DU-GEL" --confirm
```

L’ajout répété d’un même gel actif et sa levée répétée sont idempotents. Les gels libérés restent une trace opérateur ; leur propre revue de nécessité et les catégories sans échéance (comptes, recrutement retenu, liste d’opposition) doivent être arrêtées avant production. Les UUID des commandes ci-dessus sont des emplacements à remplacer, jamais des données à exécuter telles quelles.

Après désabonnement/exclusion, seuls l’adresse normalisée, le motif et la date restent dans `newsletter_exclusions` pour éviter un réenvoi. Aucun profil, langue, historique de consentement, jeton ou empreinte réseau n’y est conservé. Un rebond, une plainte ou une exclusion manuelle ne peut pas être contourné par le formulaire ; un désabonné peut demander un nouvel accord par double confirmation. Les anciens liens deviennent invalides après effacement du profil, comme lors d’un effacement administrateur ; les reprises avant cet effacement restent idempotentes. La justification et la durée de cette liste minimale restent à valider. Les statistiques de campagne reflètent les lignes d’envoi encore conservées ; elles ne justifient pas de conserver un profil effacé.

Les jetons de confirmation expirent après 48 heures et ne servent qu’une fois. L’outbox efface le jeton clair après acceptation de l’envoi ou exclusion de la file ; un échec en attente de reprise peut le conserver. Les e-mails transactionnels terminés et les tests de campagne suivent les 90 jours ; les messages de campagne actifs conservent leurs liens de désabonnement jusqu’à l’effacement du profil.

### Journaux et sauvegardes

L’API peut écrire ses accès, sans paramètres d’URL, dans `RETENTION_ACCESS_LOG_DIR` : fichiers `access-YYYY-MM-DD.log`, jours UTC et permissions 0600. Elle ne duplique pas ces événements vers stdout lorsque ce stockage est configuré. Le volume `access-logs` est privé et partagé avec le worker pour la purge ; ce dernier reçoit aussi le volume des CV pour leur effacement. Seuls les segments clos reconnus et les captures applicatives reconnues sont nettoyés ; les fichiers inconnus, liens symboliques et sauvegardes ne sont jamais supprimés par ce traitement. Les journaux Docker/Next/proxy antérieurs ou gérés hors de l’application nécessitent une politique de rotation de 30 jours dans l’hébergement ; aucune suppression de journaux de développement n’est effectuée ici.

La rétention des sauvegardes est une procédure, pas une infrastructure ajoutée : inventaire daté, accès restreint, chiffrement et sauvegarde des clés avec la base et les CV, suppression des copies ordinaires à 30 jours, gel explicite d’une copie nécessaire à un litige. Toute restauration se fait d’abord en quarantaine : réappliquer les effacements/désabonnements et gels intervenus depuis la sauvegarde, puis simuler et appliquer les échéances autorisées avant réouverture. Définir avec l’hébergement comment tenir cette liste restreinte de réconciliation et éviter la réapparition de dossiers effacés ; ne pas promettre un effacement instantané de toutes les copies. Aucun outil de purge des sauvegardes n’est installé.

### Informations juridiques avant publication

Le lot 9 remplace les anciennes pages provisoires par les textes français fournis par le responsable et leur traduction anglaise, à valider localement. Le contenu rendu est centralisé dans `frontend/content/fr.ts` et `en.ts` ; son statut figure dans [contenus.md](contenus.md#pages-légales). Cette intégration éditoriale ne constitue pas une validation de conformité juridique. Contact d’exercice des droits : **privacy@doelys.com**. La prise de connaissance des candidatures conserve la version `applications-2026-12-08-retention-draft` ; les versions déjà enregistrées ne sont pas réécrites.

Le [texte officiel de la loi togolaise n° 2019-014](https://edutech.gouv.tg/wp-content/uploads/2020/01/Loi-n-2019-014-du-29-octobre-2019-relative-a-la-protection-des-donnees-a-caractere-personnel-in-JO29102019.pdf) appelle notamment à examiner légitimité/finalités/conservation (articles 14–19), information et droits (35 et suivants), formalités (5–10) et transferts (28–31). Les mesures précontractuelles sont une base envisagée pour les devis/recrutements à la demande de la personne ; le consentement est prévu pour la newsletter. La base des autres contacts, de la sécurité, de la liste d’opposition et de la conservation des candidatures non retenues doit être qualifiée et justifiée ; ne pas importer automatiquement la notion d’intérêt légitime du RGPD dans le régime togolais.

L’applicabilité du RGPD dépend des faits : établissement dans l’Union, activités offrant des biens/services à des personnes qui s’y trouvent ou suivi de leur comportement. Selon les [lignes directrices officielles du CEPD sur l’article 3](https://www.edpb.europa.eu/system/files/documents/files/file1/edpb_guidelines_3_2018_territorial_scope_after_public_consultation_en_1.pdf), la simple accessibilité du site n’établit pas à elle seule ce ciblage. Le responsable doit confirmer établissement, publics et activités visés ; aucune applicabilité ou non-applicabilité définitive n’est affirmée. En cas d’application, examiner aussi représentation, droits et transferts pertinents.

Restent à fournir/valider : identité officielle de l’éditeur et du responsable du traitement, constitution juridique de DOELYS, bases par finalité et conservation après rejet, contrats/pays et garanties des transferts internationaux, formalités réglementaires dont IPDCP, procédure des droits et réclamations, durées des catégories non couvertes et application effective de la conservation. Le responsable indique que DOELYS n’est pas encore immatriculée ; aucune identité personnelle du fondateur, adresse sociale ou immatriculation de DOELYS n’est publiée. OVHcloud et Resend sont décrits selon les informations fournies, sans vérification des contrats ou de la production dans ce lot. La table publique expose des durées prévues ; leur affichage n’active aucune purge et ne prouve pas leur exécution. La traduction anglaise reste à valider.

### Configuration et déploiement de production

La configuration autonome est `compose.prod.yaml` ; ne jamais la superposer à `compose.yaml`. Cible : Ubuntu 24.04, `/home/ubuntu/apps/doelys`, `https://www.doelys.com` ; seul `127.0.0.1:3030` est publié. Le projet Compose `doelys-prod` possède ses propres réseaux et volumes ; aucun service ni volume RESTOVAER, Workspace ou Umami n’est référencé. Ne jamais utiliser un nettoyage Docker global sur ce VPS.

Le frontend utilise `frontend/Dockerfile.prod`, une compilation Next.js **standalone** avec Node 24, sans serveur de développement ni dépendances de test dans l’image finale. `SITE_URL` et `SITE_INDEXING_ENABLED` sont fixés à la compilation ; changer l’indexation exige donc de reconstruire le frontend. L’API, le worker et Alembic utilisent exactement la même image backend, étiquetée par `DOELYS_IMAGE_TAG`. PostgreSQL 18 possède une image légère incluant le bootstrap : aucun code source n’est monté dans la pile de production. Les services applicatifs sont exécutés sans privilèges ; les capacités sont retirées et `no-new-privileges` est activé. PostgreSQL et ClamAV conservent les droits nécessaires à leurs entrypoints officiels.

PostgreSQL utilise SCRAM-SHA-256, sans port hôte. Le compte `postgres` est réservé au bootstrap et aux opérations de base ; `doelys_owner` possède les objets et exécute les migrations, sans être superutilisateur ; `doelys_api` et `doelys_worker` disposent des opérations de données nécessaires, sans création d’objets ni administration de rôles. Le bootstrap n’est exécuté que sur un volume vide ; changer un mot de passe dans un fichier ne modifie pas un rôle existant. Les migrations terminent avec succès avant API/worker ; le frontend attend une API saine et l’API attend le scanner.

Réseaux internes distincts : frontend/API, données, API/antivirus. Seuls le worker et ClamAV ont chacun un réseau de sortie pour Resend et FreshClam. L’entrypoint ClamAV d’origine conserve l’analyse **et** les mises à jour des signatures ; son volume reste inscriptible et persistant. Le scanner n’accède ni aux CV sur disque ni au réseau des données. La recette locale utilise des signatures copiées dans un volume jetable et des réseaux sans Internet ; elle ne prouve pas l’accès au CDN FreshClam sur le VPS.

Volumes persistants : PostgreSQL (`/var/lib/postgresql`, disposition PG18), médias éditoriaux, CV privés, journaux d’accès, captures simulées éventuelles et signatures antivirus. La capture personnelle `.eml` est initialement désactivée en production, même en mode `log`. Les logs Docker tournent à 10 Mo × 3 fichiers par conteneur. Le worker publie un marqueur de vie temporaire seulement si `WORKER_HEARTBEAT_PATH` est configuré ; sa fraîcheur est vérifiée par le healthcheck. Un conteneur « unhealthy » nécessite une alerte/intervention : Docker ne le redémarre pas automatiquement pour ce seul motif.

Les plafonds mémoire cumulent environ **4,6 Gio** en fonctionnement, plus 256 Mio pendant une migration ; ClamAV en représente 3 Gio pour permettre le rechargement des signatures. Ils ne constituent pas une réservation ni une garantie de capacité. **Avant démarrage sur le VPS**, contrôler `free -h`, `df -h` et `docker stats --no-stream`, la charge des trois applications existantes et la place des sauvegardes. Construire les images successivement, en période de faible charge ; ne pas lancer de build si la marge mémoire est insuffisante. Ne pas réduire arbitrairement la mémoire ClamAV pour faire entrer la pile dans le serveur.

#### Transfert et secrets — opérations manuelles du propriétaire

Les commandes de cette section sont destinées au **terminal Bash du propriétaire**, sur le VPS ou depuis WSL selon l’indication. Elles ne sont pas exécutées par l’agent. Vérifier auparavant le DNS A de `doelys.com` et `www.doelys.com` ; ne publier un AAAA que si IPv6 fonctionne. Ne pas remplacer les autres vhosts ni modifier leurs ports.

Depuis un poste avec rsync, transférer la version validée, sans effacement distant. Les inclusions précèdent les exclusions pour conserver les modèles, jamais les secrets :

```bash
rsync -av --include='.env.example' --exclude='.env' --exclude='.env.*' \
  --exclude='.git/' --exclude='node_modules/' --exclude='.next/' \
  --exclude='.cache/' --exclude='.venv/' --exclude='__pycache__/' \
  --exclude='backups/' --exclude='logs/' --exclude='*.eml' --exclude='*.dump' \
  --exclude='*.key' --exclude='*.pem' ./ ubuntu@VPS:/home/ubuntu/apps/doelys/
```

Ne transférer aucun volume, export SQL ni compte de développement. Sur le VPS :

```bash
cd /home/ubuntu/apps/doelys
umask 077
cp -n deploy/.env.example .env.prod
for service in database migration api worker frontend; do
  cp -n "deploy/env/$service/.env.example" "deploy/env/$service/.env"
  chmod 600 "deploy/env/$service/.env"
done
chmod 600 .env.prod
```

Remplacer tous les `REPLACE_*` dans un éditeur privé ; aucun secret dans une commande, capture, ticket ou historique partagé. `openssl rand -hex 32` génère chaque nouveau mot de passe PostgreSQL et le jeton interne : quatre mots de passe **distincts**, recopiés dans les URL du rôle correspondant ; utiliser l’hexadécimal évite les erreurs d’encodage d’URL. Générer une nouvelle clé Fernet avec la bibliothèque `cryptography` de l’image backend, sans réutiliser celle du développement. La conserver hors du VPS dans un coffre sécurisé ; sa perte empêche de déchiffrer les facteurs TOTP.

| Fichier privé | Secrets autorisés |
|---|---|
| `deploy/env/database/.env` | Bootstrap PostgreSQL et mots de passe des trois rôles ; rien d’applicatif |
| `deploy/env/migration/.env` | URL PostgreSQL du propriétaire de schéma, seulement |
| `deploy/env/frontend/.env` | Jeton interne API, identique à celui de l’API ; aucun accès PostgreSQL/TOTP/Resend |
| `deploy/env/api/.env` | URL du rôle API, jeton interne, clé Fernet ; secret webhook Resend quand activé |
| `deploy/env/worker/.env` | URL du rôle worker ; deux clés d’envoi Resend quand activé ; aucun jeton interne, secret webhook ou clé Fernet |

Les valeurs sont injectées **au lancement**, jamais pendant les builds. Les fichiers ne sont pas copiés dans les images et restent ignorés par Git. L’administrateur Docker de l’hôte peut voir les environnements : restreindre le groupe Docker aux opérateurs de confiance. Éviter `docker compose config` sans `--quiet`, `docker inspect` complet, `env` et toute journalisation des fichiers privés.

Choisir un tag de livraison unique dans `.env.prod`. Conserver initialement `EMAIL_BACKEND=log`, `EMAIL_CAPTURE_DIR=` vide, `RETENTION_PURGE_ENABLED=false` et `SITE_INDEXING_ENABLED=false`. L’URL publique est HTTPS et `ADMIN_ALLOW_LOCAL_HTTP=false` ; les cookies `__Host-` Secure/HttpOnly et les contrôles d’origine/CSRF existants restent actifs.

#### Construction, migrations et premier administrateur

Utiliser systématiquement cette fonction dans le terminal VPS pour éviter le Compose de développement :

```bash
dc() { docker compose --project-name doelys-prod --env-file .env.prod -f compose.prod.yaml "$@"; }
dc config --quiet
dc build db
dc build api
dc build frontend
# Une fois l’image backend construite : générer la nouvelle clé, puis la saisir dans api/.env.
dc run --rm --no-deps --entrypoint python api -c \
  'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'
# Vérifier les fichiers privés et l’absence de REPLACE_* avant ce démarrage.
dc up -d --wait --wait-timeout 900
dc ps
dc exec api python -m app.admin create production-admin --role admin
```

La création est interactive : mot de passe fort, authentificateur TOTP, vérification du code et codes de récupération à conserver dans le coffre. Ne pas rediriger cette commande vers un journal et ne pas créer de compte de démonstration. La base et tous les stockages métier sont initialement vides. Si le bootstrap PostgreSQL échoue, diagnostiquer le volume et les rôles avant de recommencer : un répertoire déjà initialisé ne rejoue pas le script. Ne jamais lancer `down -v` pour « réparer » une production contenant des données.

#### Nginx et certificats

`deploy/nginx/doelys-http.conf` est le vhost temporaire ACME, qui répond 503 en dehors du challenge. Il ne rend pas l’administration accessible en HTTP. `deploy/nginx/doelys.conf` est le vhost HTTPS final ; il attend le certificat couvrant **les deux domaines** sous le nom Certbot `doelys.com` :

```bash
sudo install -d -m 755 /var/www/doelys-acme
sudo install -m 644 deploy/nginx/doelys-http.conf /etc/nginx/sites-available/doelys
sudo ln -s /etc/nginx/sites-available/doelys /etc/nginx/sites-enabled/doelys
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/doelys-acme --cert-name doelys.com \
  -d doelys.com -d www.doelys.com
sudo install -m 644 deploy/nginx/doelys.conf /etc/nginx/sites-available/doelys
sudo nginx -t && sudo systemctl reload nginx
```

Vérifier que le lien/vhost `doelys` n’existe pas déjà avant de l’installer ; sauvegarder son ancienne version s’il existe. La configuration ne touche aucun autre site. Conserver le mécanisme de renouvellement Certbot existant et vérifier son rechargement Nginx après renouvellement ; `certbot renew --dry-run` relève de la recette manuelle du serveur. Aucun certificat ni DNS réel n’est créé pendant la préparation locale.

Le proxy transmet Host et schéma HTTPS, **remplace** l’adresse de transfert par l’adresse du visiteur vue par Nginx et conserve les corps bruts et en-têtes Svix. La limite HTTP est de 12 Mio pour laisser passer les enveloppes des CV et médias de 5 Mio ; les limites applicatives inférieures restent actives. Les réponses ne sont pas mises en cache et le streaming Next.js n’est pas tamponné. HTTP et le domaine sans www redirigent en 308 vers `https://www.doelys.com`, chemin et paramètres conservés. HSTS commence à un jour, sans `includeSubDomains` ; le prolonger demande une vérification des sous-domaines. Les accès Nginx ne sont pas journalisés ; le fichier d’erreurs critiques doit rester restreint et être couvert par la rotation Nginx existante, au plus trente jours.

**404 sans JavaScript :** le défaut Next.js 16.5.0 est reproduit sur les routes inconnues (statut 404 mais corps vide). Le vhost final applique un secours uniquement aux documents publics GET/HEAD : réponse originale 404 remplacée par `app/[locale]/error-response/page.tsx`, qui réutilise intégralement le composant et les textes 404 existants, avec le statut **404**, la bonne langue et `noindex`. Cette route est `internal` dans Nginx. Les routes administratives, newsletter, candidatures, médias et réponses de mutation restent hors de l’interception ; leurs codes et corps sont conservés. Le port frontend ne doit jamais être exposé directement. Sans ce vhost, le défaut natif de Next reste présent ; retirer le contournement seulement après une correction amont et une recette serveur. Aucun patch de dépendance ni option Next expérimentale n’est utilisé pour ce défaut.

#### Activation après recette de production

Vérifier FR/EN, connexion TOTP, médias, CV, formulaires, 404, sauvegarde/restauration et signatures. Les pages légales intègrent les textes fournis au lot 9 sans encadré provisoire public ; les arbitrages juridiques recensés ci-dessus restent ouverts. L’image de marque et les contenus anglais gardent leurs réserves de validation.

Pour Resend, renseigner **uniquement** dans le fichier worker les deux clés restreintes aux domaines respectifs, les budgets journaliers/mensuels et la cadence allouée avec RESTOVAER. Garder la capture vide. Après décision explicite, passer `EMAIL_BACKEND=resend` et recréer le worker (`dc up -d --no-deps worker`). Configurer côté Resend le webhook HTTPS `https://www.doelys.com/webhooks/resend` pour remise, échec, rebond et plainte ; placer son secret seulement dans le fichier API et recréer l’API. Ne pas afficher les clés ni journaliser les corps d’événements. L’absence de secret garde la réception refusée, et non ouverte. Faire ensuite un essai réel contrôlé par le propriétaire ; l’agent n’en effectue aucun.

Ne pas activer les purges pendant la recette. Leur activation exige simulation, validation des catégories, gels et bases juridiques puis modification volontaire du fichier worker. L’indexation ne sera activée qu’après validation des contenus, HTTPS et canonical : modifier `.env.prod`, choisir un nouveau tag, reconstruire le frontend et le recréer. Les procédures de suivi SEO restent dans la section correspondante.

#### Sauvegarde, restauration et retour arrière — DOELYS uniquement

Prévoir une sauvegarde quotidienne chiffrée hors du VPS, conservation initiale de trente jours, contrôle d’intégrité et restauration périodique isolée. Avec 46 Gio disponibles, dimensionner la rétention selon la taille réelle des CV/médias ; ne pas conserver trente copies volumineuses sur ce seul disque. Les clés Fernet, fichiers privés, version livrée et configuration Nginx doivent être conservés séparément dans le coffre chiffré. PostgreSQL, médias et CV doivent former un même point cohérent ; un dump seul ne sauvegarde pas les documents.

Exemple Bash local au VPS, sous `umask 077`, dans une fenêtre de maintenance annoncée :

```bash
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup="/home/ubuntu/backups/doelys/$stamp"
mkdir -p "$backup"
dc stop frontend api worker
dc exec -T db sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h127.0.0.1 -Upostgres -d "$POSTGRES_DB" -Fc' > "$backup/database.dump"
image=$(dc images -q api | head -n 1)
docker run --rm --network none --user root --volumes-from "$(dc ps -aq api)":ro \
  -v "$backup:/backup" --entrypoint tar "$image" \
  -czf /backup/files.tar.gz -C /var/lib/doelys editorial applications access-logs
docker run --rm --network none --user root --volumes-from "$(dc ps -aq worker)":ro \
  -v "$backup:/backup" --entrypoint tar "$image" \
  -czf /backup/captures.tar.gz -C /var/lib/doelys mail-capture
sudo chown "$(id -u):$(id -g)" "$backup/files.tar.gz" "$backup/captures.tar.gz"
dc up -d --wait
sha256sum "$backup"/* > "$backup/SHA256SUMS"
```

Vérifier chaque code de sortie et redémarrer les services même si une étape de sauvegarde échoue ; ne jamais considérer une archive partielle comme valide. Chiffrer ces exports avant copie hors site avec l’outil de sauvegarde retenu ; aucune infrastructure de sauvegarde distante n’est créée ici. Les signatures ClamAV sont persistantes mais régénérables ; leur archivage n’est pas nécessaire à la restitution des données métier.

Restaurer d’abord dans une **pile DOELYS dédiée et vide**, jamais sur le volume d’une autre application : démarrer uniquement `db` pour créer les rôles, puis restaurer le dump sous `doelys_owner` avec `pg_restore --single-transaction --exit-on-error --clean --if-exists --no-owner`. Les rôles doivent garder leurs noms pour restaurer les ACL et privilèges par défaut ; ne pas utiliser `--no-acl`. `--clean` n’est autorisé ici que sur la destination de restauration vide, jamais sur une base en service. Fournir le mot de passe depuis les variables privées du conteneur, jamais comme argument ou URL imprimée. Créer sans les démarrer les conteneurs API/worker pour préparer les volumes (`dc create api worker`), puis extraire les archives avec un conteneur utilitaire `--network none --user root --volumes-from ID` et le backup monté en lecture seule (`tar -xzf … -C /var/lib/doelys`). Ce conteneur utilitaire n’hérite pas du retrait de capacités des applications : il peut restaurer les propriétaires des fichiers privés. Vérifier ensuite propriétaires, empreintes, version Alembic et cohérence des documents. Réinjecter la **clé Fernet d’origine** avant tout accès administrateur. Ne démarrer le worker qu’après avoir vérifié son mode d’envoi. Valider restauration, accès et téléchargements avant bascule.

Pour une mise à jour : sauvegarder le point cohérent, conserver l’ancien tag et les images, transférer les fichiers validés sans écraser les `.env`, construire le nouveau tag, arrêter frontend/API/worker puis exécuter `dc run --rm migrate` et `dc up -d --wait`. Une migration déjà marquée réussie doit être relancée pour chaque livraison ; ne pas se fier au seul ancien conteneur `migrate` terminé. Contrôler santé, formulaires et journaux avant réouverture.

Retour arrière : si le schéma reste compatible, reprendre l’ancien tag et son source de livraison sans reconstruire ni supprimer les volumes, puis recréer les services applicatifs. Si la migration n’est pas compatible, rester en maintenance et restaurer **ensemble** base, documents et secrets du point précédent, dans une nouvelle pile validée avant bascule. Ne pas faire d’`alembic downgrade`, de suppression de volume ou de `docker system prune` à l’aveugle. Les envois déjà acceptés par Resend ne sont pas annulables ; rapprocher l’outbox et la fenêtre d’idempotence avant de reprendre un ancien état.

La CSP bloque objets, changement de base et encadrement, mais autorise encore les scripts en ligne ; aucune XSS exploitable n’en découle à elle seule. Une [CSP par nonce](https://nextjs.org/docs/app/guides/content-security-policy) impliquerait de revoir le rendu statique/dynamique et demande validation. Le vhost fourni prépare HSTS à un jour ; son prolongement et `Permissions-Policy` restent à décider. Les restrictions applicatives de conteneur (`no-new-privileges`, capacités, ressources) sont prévues dans le Compose de production ; rendre les systèmes de fichiers entièrement non inscriptibles exigerait de distinguer les caches Next.js et fichiers temporaires. Les avis applicatifs npm/Python ne couvrent pas les paquets système des images de production : maintenir aussi les images de base.

## Référencement, partage et accessibilité — lot 7.5

### Origine et indexation par environnement

`SITE_URL` fixe l’origine des canonicals, `hreflang`, Open Graph, sitemap et données structurées. Elle sert aussi aux contrôles d’origine et aux cookies : sa valeur par défaut reste locale. Les pages prérendues (accueil, contact, pages légales), `robots.txt` et les en-têtes HTTP lisent les variables à la compilation. Le build public reçoit donc `SITE_URL=https://www.doelys.com` et `SITE_INDEXING_ENABLED=true`.

Sans cette dernière valeur (développement, tests, préproduction), aucun contenu n’est indexable :
- toutes les réponses portent `X-Robots-Tag: noindex, nofollow` et les pages la balise équivalente ;
- `robots.txt` n’annonce pas de sitemap mais n’interdit pas l’exploration, afin que la directive puisse être lue.

La pile de test navigateur active l’indexation sur son réseau interne pour vérifier les directives publiques. Ce réglage n’est pas un contrôle d’accès : l’administration reste authentifiée, `noindex` et exclue de l’exploration par `robots.txt`.

### Pages indexables et versions linguistiques

| Pages | Versions déclarées | `x-default` |
|---|---|---|
| Accueil `/fr`, `/en` | FR et EN | `/`, qui redirige (307, `Vary: Accept-Language`) selon la langue du navigateur, français par défaut |
| Contact, Publications, Carrières, mentions légales, confidentialité | FR et EN | Version française, langue de repli du proxy |
| Article ou offre publié | Versions publiées seulement | Version française si elle existe, sinon la seule version publiée |

Ne sont pas indexés :
- recherches, filtres et pages suivantes des listes (`noindex, follow`) ;
- adresses à paramètres comme `?translation=missing` ou `?utm_*`, dont le canonical désigne l’adresse sans paramètre ;
- formulaire de candidature, pages newsletter, aperçus, administration et pages 404 ;
- brouillons, offres clôturées et contenus archivés, qui répondent 404.

Le sitemap déclare les mêmes alternatives que le HTML, `x-default` compris. L’ensemble est vérifié par `frontend/tests/seo.test.mjs`, `frontend/tests/smoke.test.mjs` et les parcours navigateur.

### Titres, partage et données structurées

- **Titres :** l’accueil porte le titre approuvé (voir [contenus](contenus.md#métadonnées-et-partage)). Les autres pages suivent le gabarit « %s — DOELYS ».
- **Open Graph** (`lib/metadata.ts`) : chaque page publique déclare nom du site, URL canonique, langue `fr_FR` ou `en_US`, et langue alternative seulement si la traduction existe. Next.js remplace l’objet Open Graph parent au lieu de le fusionner : chaque page passe donc par cette fonction.
- **Image de partage :** l’image provisoire `images/doelys-share.png` (1200 × 630) reprend la marque provisoire et la signature. La couverture d’un article la remplace. La carte Twitter en est déduite.
- **Favicon :** l’icône existante `app/icon.svg` est conservée. `/favicon.ico` répond 404 ; il sera ajouté avec le logo final.
- **Données structurées** (`lib/structured-data.ts`) : elles ne reprennent que des faits visibles.
  - Accueil : `WebSite` (nom du site) et `Organization` (nom, adresse du site, présentation affichée). `sameAs` n’apparaît que pour les profils configurés, donc affichés dans le footer. Ni logo, ni adresse, ni note, ni nom alternatif.
  - Articles : `Article` et `BreadcrumbList`.
  - Offres : `BreadcrumbList` seulement. `JobPosting` exige un lieu structuré (pays, télétravail), un type de contrat normalisé et une date de fin que le modèle des offres ne contient pas (voir [points ouverts](roadmap.md#fonctionnement-à-préciser)).
  - Aucun `LocalBusiness` : aucune adresse ouverte au public n’est déclarée.

Google décide seul de l’affichage : titre, extrait, nom du site et liens annexes peuvent différer de ces signaux.

### Accessibilité et performances

**Contrôles automatisés d’accessibilité :** axe s’exécute avec les critères WCAG 2.0 à 2.2 A/AA et les bonnes pratiques. `target-size`, désactivée par défaut dans axe, est demandée explicitement sur le public et sur chaque module d’administration (`frontend/e2e/admin-navigation.spec.ts`). S’y ajoutent des contrôles du clavier, du focus, des menus et dialogues, du mouvement réduit et du reflow à 320 px.

**Liens dans le texte :** dans un paragraphe des pages simples, ils sont soulignés et de couleur distincte (WCAG 1.4.1).

**Limites :** ces contrôles automatisés, complétés de vérifications manuelles partielles, ne valent pas déclaration de conformité. Un passage avec lecteurs d’écran (NVDA, VoiceOver) et des utilisateurs reste recommandé.

**Performances :** les mesures du lot sont des données de laboratoire, prises sur un build de production local isolé (Lighthouse 13.7 et Playwright, plusieurs passages bureau/mobile). Elles ne remplacent pas les données de terrain (Core Web Vitals de Search Console, issues de CrUX). Sur mobile simulé, le LCP de l’accueil dépasse 2,5 s à cause de l’animation d’entrée validée du texte d’introduction (délai de 500 ms puis fondu), et non du réseau ou des ressources. Elle n’est pas modifiée sans décision.

### Suivi après la mise en ligne

Ces opérations relèvent du responsable du domaine. Le projet ne crée aucun compte, ne modifie pas le DNS et n’ajoute ni mesure d’audience ni publicité.

1. **Contrôle du site public :**
   - `https://www.doelys.com/robots.txt` annonce le sitemap, sans interdiction globale ;
   - `/sitemap.xml` utilise l’origine HTTPS publique ;
   - les pages publiques ne portent `noindex` ni en en-tête ni en balise ;
   - les canonicals et `hreflang` sont en HTTPS.
2. **Google Search Console :**
   - créer une propriété de domaine `doelys.com` (validation DNS par le titulaire) ou de préfixe `https://www.doelys.com/` ;
   - soumettre `https://www.doelys.com/sitemap.xml` dans « Sitemaps » ;
   - inspecter `/fr`, `/en` et une page de chaque type (« Tester l’URL en ligne »), et ne demander l’indexation que pour les pages clés.
3. **Bing Webmaster Tools :**
   - ajouter le site, par import depuis Search Console ou par validation DNS ;
   - soumettre le même sitemap et inspecter les mêmes URL.
4. **Suivi** (chaque semaine le premier mois, puis chaque mois) :
   - rapport d’indexation des pages : les exclusions « noindex » attendues sont les filtres, la candidature et la newsletter ; une 404 inattendue, une erreur 5xx ou une redirection en chaîne est à corriger ;
   - rapport « Fil d’Ariane » des données structurées ;
   - Core Web Vitals sur données de terrain, disponibles seulement avec un trafic suffisant ;
   - impressions, clics, CTR et position moyenne par page, pays et langue.
5. **Après toute modification de domaine, de redirection ou de structure :** resoumettre le sitemap et inspecter les URL concernées.

## Transport Resend — lot 7.6.2

Le transport utilise le client HTTP déjà installé, l’outbox PostgreSQL et le worker existants. Aucun SDK, service de file, écran, modèle éditorial ou déclencheur métier n’est ajouté. `EMAIL_BACKEND=log` demeure le défaut ; Compose le force en développement et en test. Aucune clé réelle ni configuration distante n’est nécessaire aux tests.

### Configuration réservée au backend

| Paramètre | Responsabilité |
|---|---|
| `RESEND_TRANSACTIONAL_API_KEY` | Clé « Sending access », limitée à `notifications.doelys.com` : contact, recrutement, système et confirmation d’abonnement. Worker seulement. |
| `RESEND_EDITORIAL_API_KEY` | Autre clé « Sending access », limitée à `news.doelys.com` : campagnes et tests éditoriaux. Worker seulement. |
| `RESEND_DAILY_BUDGET`, `RESEND_MONTHLY_BUDGET` | Allocations DOELYS explicites, fixées avec le responsable du compte partagé et de RESTOVAER. Zéro par défaut bloque l’activation réelle. |
| `RESEND_SEND_INTERVAL_MS` | Cadence commune aux deux clés et à tous les workers utilisant cette base : au moins 1 000 ms entre réservations. |
| `RESEND_WEBHOOK_SECRET` | Secret de signature du point de réception ; API seulement, jamais Next.js. En Compose local, l’API reçoit ses secrets via `backend/.env.admin`, le worker via `backend/.env`. |

En mode réel, la configuration refuse les clés manquantes ou identiques, les budgets nuls, la capture locale et les expéditeurs hors du domaine de leur canal. L’ancien `RESEND_API_KEY` unique ne permet plus d’activer l’envoi. Les erreurs de configuration masquent les valeurs d’entrée. Ne placer aucune de ces valeurs dans une variable `NEXT_PUBLIC_*`, une image ou un fichier versionné. Les réglages d’expéditeur et de Reply-To du lot 7.6.1 restent inchangés.

### Envoi, reprises et interruptions

La migration additive `0014` ajoute le checkpoint de dispatch, les informations minimales de livraison et la table de budget partagé ; elle ne réécrit aucune donnée antérieure. Après vérification isolée, elle est appliquée à la base de développement, sauvegardée au préalable dans `backups/pre-0014-20261208T231107/` (ignoré par Git, accès local restreint). La restauration isolée et les empreintes des colonnes antérieures et des trois stockages persistants confirment leur conservation. Les services API/worker sont reconstruits et Compose Watch rétabli ; les envois restent simulés et les purges désactivées.

Avant toute tentative, le worker vérifie l’éligibilité existante, réserve le budget puis enregistre dans une courte transaction la copie exacte du message et la date du premier dispatch. Un bail de 30 secondes utilise `next_attempt_at` ; une seconde transaction reprend le verrou avant l’appel réseau. Ainsi, une interruption après acceptation distante conserve le même UUID d’outbox, le même expéditeur, le même HTML, le même texte et les mêmes en-têtes au redémarrage. La copie contient des données personnelles et des liens secrets : elle reste dans la base privée, n’est jamais journalisée, et est effacée après acceptation, annulation, exclusion ou rejet définitif. Un échec transitoire conserve cette copie pour permettre la reprise ; l’historique suit la conservation des e-mails et les blocages juridiques existants.

Le délai HTTP est de 10 secondes, sans reprise implicite du client. Les timeouts, erreurs réseau, 408, 5xx et `concurrent_idempotent_requests` déclenchent les reprises progressives existantes ; les rejets permanents, dont `invalid_idempotent_request`, arrêtent la ligne sans générer une nouvelle clé. Les corps d’erreur fournisseur sont ignorés. L’identifiant fournisseur n’est accepté qu’après validation de la réponse ; une réponse 2xx illisible est traitée comme incertaine.

Les clés d’idempotence Resend expirent après **24 heures**. Le worker borne donc les tentatives à **23 heures depuis le checkpoint initial**, avec une heure de marge, même après redémarrage ou pauses 429. Les seize tentatives restent un plafond supplémentaire. `--retry-failed` ne réactive ni les rejets permanents, ni les fenêtres expirées, ni les échecs de livraison déjà signalés. Les anciennes tentatives sans date fiable sont bloquées en mode réel (`LegacyDispatchNeedsReview`). Une intervention humaine doit rapprocher les messages incertains avec le fournisseur ; aucune réémission automatique après expiration et aucune promesse d’« exactement une fois » au-delà de cette fenêtre.

### Quotas du compte partagé

La table `email_transport_state` conserve une cadence et des compteurs communs à tous les workers DOELYS, par jour et mois UTC, indépendamment de la clé. Chaque tentative HTTP, y compris les reprises et rejets, consomme une unité locale : c’est volontairement plus conservateur que le décompte fournisseur. Un 429 impose une pause commune ; `Retry-After` est respecté, sans réduction à une heure. Les quotas journaliers/mensuels épuisés reportent jusqu’à la prochaine frontière UTC correspondante. Un succès avec `ratelimit-remaining=0` reporte aussi les autres envois selon `ratelimit-reset`. Les pauses longues n’immobilisent pas le traitement périodique du worker.

Deux clés **n’isolent pas** les limites du compte Resend. Le site ne consulte ni ne modifie RESTOVAER et n’utilise aucune clé « Full access » pour lire l’usage du compte. Les budgets et la cadence DOELYS doivent être alloués en laissant une réserve pour RESTOVAER, les autres applications et les éventuels e-mails entrants, puis confrontés aux limites réelles du plan. Cette allocation protège la part DOELYS ; garantir la capacité restante malgré une consommation externe inconnue exige une coordination au niveau du compte, hors du présent développement. Ne pas activer les envois réels avant cet arbitrage.

### Webhooks et confidentialité

Le relais existant transmet les octets sans conversion JSON ; l’API vérifie la signature sur ce corps brut avant parsing. Les signatures multiples permettent une rotation côté fournisseur, tout en conservant la tolérance de cinq minutes. La clé doit être un secret base64 valide d’au moins seize octets ; les requêtes altérées, sans signature ou trop anciennes sont refusées. L’identifiant Svix déduplique les traitements dans la même transaction que leurs effets.

Les événements `email.delivered`, `email.failed`, `email.bounced` et `email.complained` sont corrélés à l’identifiant Resend. Les événements reçus avant la validation de la transaction d’envoi sont rapprochés dès le retour fournisseur ; un verrou transactionnel de corrélation ferme la course entre ces deux opérations. Leur corps, destinataire, objet et motif libre ne sont pas conservés. Les doublons sont sans effet. L’heure de création fournisseur départage livraison/échec ; les rebonds et plaintes restent prioritaires, une plainte ne pouvant être rétrogradée par un rebond tardif. Une livraison tardive ne réactive jamais un abonnement exclu. `sent` signifie toujours « accepté » et le résultat de livraison est conservé séparément, sans changement du dashboard ni envoi automatique supplémentaire. Le double opt-in, l’éligibilité par langue et le désabonnement restent les règles existantes.

Références : [envoi](https://resend.com/docs/api-reference/emails/send-email), [idempotence](https://resend.com/docs/dashboard/emails/idempotency-keys), [erreurs](https://resend.com/docs/api-reference/errors), [limites partagées](https://resend.com/docs/api-reference/rate-limit), [signature des webhooks](https://resend.com/docs/webhooks/verify-webhooks-requests), [types d’événements](https://resend.com/docs/webhooks/event-types).

## Modèles d’e-mails — lot 7.6.1

Les neuf modèles V1 validés (maquettes HTML FR/EN) sont intégrés au rendu existant. Le transport réel relève du lot 7.6.2 : ce lot n’envoie rien, n’appelle pas Resend et ne modifie ni DNS ni configuration externe.

### Organisation

| Module (`backend/app/services/`) | Rôle |
|---|---|
| `email_design.py` | Identité : `BRAND`, devise, `SITE_DISPLAY` (toujours `https://www.doelys.com`), `SERIES` (« Perspectives », provisoire). Couleurs des maquettes, sans vert. Gabarits `letter` (correspondance), `card` (notification et abonnement) et `editorial` (newsletter), composants, échappement et `safe_url`. |
| `email_texts.py` | Textes FR/EN des maquettes ; les textes ajoutés pour des cas absents des maquettes sont marqués « Proposed ». |
| `email_templates.py` | Neuf fonctions pures qui renvoient objet, préheader, HTML et texte, construits à partir des mêmes données. |
| `newsletter_render.py` | URL publiques et rendu des blocs éditoriaux. `render_campaign` et `render_confirmation` délèguent aux modèles : aperçu, tests et campagnes partagent toujours un rendu unique. |

`brand_mark()` est le seul point qui affiche le logotype texte : le logo définitif s’y branchera sans toucher aux modèles. Aucun moteur de gabarits n’est ajouté : neuf modèles fixes, écrits en f-strings, avec échappement systématique.

### Modèles et déclencheurs

Aucun déclencheur, type d’outbox ni migration n’est ajouté. Le contenu est rendu par le worker au moment de l’envoi.

| Famille | Modèle | Déclencheur | Données dynamiques |
|---|---|---|---|
| A | Accusé de contact | Existant : demande de contact | Nom filtré, langue |
| A | Accusé de candidature | Existant : candidature | Prénom filtré, intitulé publié de l’offre ou variante spontanée |
| A | Invitation à un entretien | Aucun : rendu seulement | Idem |
| A | Candidature non retenue | Aucun : rendu seulement | Idem |
| B | Notification de contact | Existant | Nom, type (contact ou devis), date de réception à l’heure de Paris, lien `/{locale}/admin/inquiries/{id}` |
| B | Notification de candidature | Existant | Nom du candidat, poste (offre seulement), type, lien `/{locale}/admin/applications/{id}` |
| C | Confirmation d’abonnement | Existant : double opt-in | Lien à usage unique ; durée tirée de `CONFIRMATION_LIFETIME` (48 heures) |
| C | Confirmation de désabonnement | Aucun : rendu seulement | — |
| D | Newsletter | Existant : campagnes et envois de test | Objet, préheader et blocs de la campagne ; lien de désabonnement ou mention de test ; liens Confidentialité et Publications |

Les changements de statut d’une candidature n’envoient toujours rien : l’entretien et le refus ne peuvent pas partir involontairement.

### Expéditeurs et réponses

Les expéditeurs sont lus par le worker seulement ; les adresses de réponse le sont aussi par l’API, pour l’aperçu des campagnes. Les adresses d’envoi ne reçoivent jamais de réponses. `EMAIL_FROM` est supprimée ; une valeur vide reprend la valeur par défaut.

| Canal | Variable | Défaut |
|---|---|---|
| Contact | `EMAIL_FROM_CONTACT` | `DOELYS <contact@notifications.doelys.com>` |
| Recrutement | `EMAIL_FROM_RECRUITMENT` | `DOELYS <recrutement@notifications.doelys.com>` |
| Notifications internes | `EMAIL_FROM_SYSTEM` | `DOELYS <system@notifications.doelys.com>` |
| Abonnement | `EMAIL_FROM_SUBSCRIPTION` | `DOELYS <newsletter@notifications.doelys.com>` |
| Newsletter | `EMAIL_FROM_NEWSLETTER` | `DOELYS <newsletter@news.doelys.com>` |
| Réponses contact | `EMAIL_REPLY_TO_CONTACT` | `contact@doelys.com` |
| Réponses recrutement | `EMAIL_REPLY_TO_RECRUITMENT` | `recrutement@doelys.com` |

| E-mail | Canal | Reply-To |
|---|---|---|
| Accusé et notification de contact | Contact, puis notifications internes | Réponses contact |
| Accusé, entretien et refus de candidature | Recrutement | Réponses recrutement |
| Notification de candidature | Notifications internes | Réponses recrutement |
| Confirmation d’abonnement, désabonnement, campagne et test | Abonnement ou newsletter | Réponses contact |

Changement de comportement : la notification de contact n’a plus le demandeur en Reply-To, et les accusés ne renvoient plus vers `NOTIFICATION_EMAIL`. Les destinataires des notifications restent `NOTIFICATION_EMAIL` et `RECRUITMENT_NOTIFICATION_EMAIL`. `NOTIFICATION_LOCALE` (`fr` par défaut) fixe la langue des notifications internes et de leurs liens. Les signatures affichent l’adresse de réponse du canal.

### Sécurité et confidentialité

- **Valeurs dynamiques :** toutes sont échappées. Les liens passent par `safe_url`, qui n’accepte que `https`, `http` et `mailto`, sans espace ni caractère de contrôle ; les liens des blocs restent validés par les schémas éditoriaux.
- **Salutation :** le nom saisi (contact) ou le prénom (candidature) n’est affiché que s’il ressemble à un nom. Après normalisation NFC : 40 caractères et quatre mots au plus, uniquement des lettres séparées par une espace, un tiret ou une apostrophe. Sinon « Bonjour, » / « Hello, ». Aucun autre texte saisi n’est repris dans un e-mail adressé au public.
- **En-têtes :** les objets transactionnels sont fixes. `Email` refuse CR, LF et NUL dans le destinataire, le Reply-To, l’objet, l’expéditeur et les en-têtes ; les expéditeurs sont validés au chargement de la configuration.
- **Contenu :**
  - aucune pièce jointe, `Email` n’ayant aucun champ prévu pour en porter ;
  - aucune image dans les e-mails transactionnels ;
  - aucun pixel de suivi, aucune réécriture de lien, aucun JavaScript ni police distante.
- **Notifications internes :** seulement le nom, le type, la date ou le poste, et un lien vers la fiche authentifiée. Elles ne contiennent ni adresse, ni téléphone, ni message, ni lettre, ni poste recherché, ni CV.
- **Jetons et conservation :** inchangés. Les liens restent à usage unique et le secret est effacé après acceptation ; rien de nouveau n’est stocké.

### Compatibilité et limites

Les gabarits reprennent les techniques des maquettes :
- tableaux de présentation, styles en ligne, blocs conditionnels pour Outlook et boutons à cellule pleine ;
- polices système Arial et Georgia ;
- préheader caché et déclaration `color-scheme: light` ;
- media queries à 480, 620 et 640 px, reprises des maquettes ;
- repère `<main>` et, dans la newsletter, la rubrique en titre de premier niveau, pour les technologies d’assistance. Axe contrôle l’aperçu dans les tests navigateur.

Les tests vérifient la structure HTML, l’échappement, les liens et les versions texte. Les exemples ont été contrôlés dans Chromium à 760 et 375 px, sans débordement horizontal.

Un navigateur ne remplace pas un client de messagerie : Gmail, Outlook, Apple Mail, Thunderbird, les applications mobiles et le mode sombre n’ont pas été testés. Certains clients ignorent les media queries ou recolorent les e-mails malgré `color-scheme`. Ces vérifications exigent des envois réels, prévus au lot 7.6.2.

### Exemples pour la recette

`backend/tests/email_samples.py` écrit chaque modèle en FR et EN, avec des variantes (candidature spontanée, nom refusé, valeurs longues et caractères spéciaux). Chaque exemple est produit en HTML, en texte et en `.eml` au format de la capture locale. Le script n’utilise que des données fictives et des domaines réservés, sans base, réseau ni transport. Commande : README [backend](../backend/README.md#review-the-email-templates). La sortie doit rester dans un répertoire ignoré, par exemple `.cache/`.

## Conventions de maintenance

Les routes FastAPI adaptent HTTP et la validation ; les services portent les permissions, transactions et règles métier ; les modèles et migrations décrivent la persistance. Next.js garde ses relais API exclusivement côté serveur, les contrôles d’origine/CSRF et les vues FR/EN. Le worker reste un processus distinct qui traite l’outbox écrite avec les dossiers métier. Ne pas introduire de couche repository, framework de tâches ou client API généré sans besoin concret.

Les transactions utilisent les contextes SQLAlchemy ; les sessions, fichiers, sockets de scan et sous-processus PDF ont des limites et des durées de vie explicites. Le chargement des traductions d’une liste de campagnes utilise `selectinload` : son nombre de lectures ne doit pas croître avec le nombre de campagnes. Les listes éditoriales et d’offres conservent leurs chargements groupés existants. Une modification de requête doit conserver filtres, pagination, ordre et droits.

Le nettoyage périodique part de `services.retention.run` ; il peut utiliser les primitives newsletter, jamais l’inverse. L’ancien relais `newsletter.housekeeping`, qui n’était plus utilisé par le worker, est supprimé pour garder ce sens de dépendance. Préserver la simulation, les gels de conservation, les ancrages calendaires, l’effacement reprenable des CV et la désactivation des purges locales.

Le décodage des erreurs des relais éditorial/newsletter/carrières est partagé dans `frontend/lib/api-errors.ts` : seuls code, nom de champ et code de validation sont conservés. Une erreur JSON nulle, primitive ou non JSON ne doit pas masquer le statut HTTP d’origine. Les préfixes API, délais, sessions, CSRF, limites de champs et protections de cache restent propres à chaque relais ; aucun proxy générique pilotable par le navigateur n’est ajouté.

La CI contrôle le contrat OpenAPI versionné en le comparant au schéma FastAPI, en plus des vérifications existantes. Les tests de production frontend démarrent un serveur éphémère avec une configuration HTTP de boucle locale et une API volontairement inaccessible ; ils ne doivent pas hériter des adresses ou secrets réels de l’opérateur. Cette configuration de test ne change pas la politique de cookies de l’application.

### Limites à traiter selon les volumes et l’exploitation

| Priorité | Limite confirmée et impact | Suite proposée | Coût / risque |
|---|---|---|---|
| P2, avant activation des purges à grand volume | La rétention matérialise les identifiants éligibles et fait des contrôles de gel par dossier ; la durée de transaction et la mémoire peuvent croître avec le stock. Le même worker traite les e-mails. | Proposer des lots bornés et une reprise entre lots, avec simulation, gels et suppression documentaire inchangés ; mesurer sur données synthétiques avant arbitrage. Les purges locales restent désactivées. | Moyen / élevé pour la confidentialité et les concurrences : validation de la proposition avant modification |
| P2, couverture CI | Les tests navigateur et les contrôles ClamAV réels sont exécutables localement en isolation, mais ne sont pas inclus dans le job backend natif actuel ; la CI est déclenchée au push. | Arbitrer l’ajout de jobs navigateur/scanner et du contrôle des pull requests, selon les moyens et les signatures antivirus disponibles sur les runners. Aucun workflow distant n’est exécuté pendant l’audit local. | Moyen / faible pour le produit, à vérifier sur le runner choisi |
| P3, croissance éditoriale | Les facettes publiques et les références auteurs/catégories parcourent les instantanés publiés ; le lancement d’une campagne matérialise son audience avant insertion par lots. | Mesurer avec le volume prévu ; réduire les projections ou paginer si le coût le justifie. Ne pas ajouter index JSON, extension ou moteur de recherche par anticipation. | Moyen / moyen pour les filtres et l’idempotence |

Les grands espaces de rédaction, DTO frontend écrits à la main et styles publics/administratifs restent en place : leur taille ou une préférence d’organisation ne suffisent pas à justifier une refonte. Les jetons graphiques, composants administratifs, éditeur commun et hook de sauvegarde sont réutilisés ; préserver leurs comportements et les contenus approuvés.

## Exploitation locale

### Première configuration

Depuis la racine, seulement si `backend/.env.admin` n’existe pas :

```powershell
./scripts/initialize-admin.ps1
docker compose up -d --build
```

Si la clé existe, la conserver ; le script refuse tout écrasement. Sauvegarder ce fichier privé avec la base : perdre ou remplacer la clé rend les secrets TOTP existants illisibles. Ne jamais coller son contenu dans une conversation ou un journal.

Après une évolution de `compose.yaml`, arrêter puis relancer tout ancien `docker compose --watch` : un observateur ancien peut garder une configuration en mémoire et recréer API/worker sans les nouveaux volumes, réseaux ou variables. Comparer les montages et paramètres effectifs au fichier courant ; une API saine au niveau SQL ne prouve pas l’accès au stockage ou à ClamAV. Recréer uniquement les conteneurs nécessaires avec les volumes existants ; ne jamais supprimer les volumes de développement pour corriger cette dérive.

Sous Windows, le processus greffon `docker-compose.exe` de Watch peut survivre à son parent `docker.exe` : contrôler les deux processus et la commande du projet concerné avant reconstruction. Après reprise, vérifier une synchronisation réelle et les redémarrages attendus, puis l’état de l’API/worker et leurs paramètres effectifs. Les purges doivent rester désactivées et `EMAIL_BACKEND=log` en développement.

Le répertoire `app/` de l’image backend de développement appartient à l’utilisateur non privilégié `nobody`, afin que Watch puisse aussi supprimer les fichiers synchronisés. Une synchronisation réussie ne suffit pas à vérifier cette permission : contrôler également la suppression d’un fichier temporaire, sans modifier les volumes persistants.

Avant une migration locale, suspendre les services applicatifs et Watch pour figer les écritures ; créer une archive `pg_dump --format=custom` dans un dossier privé ignoré par Git, conserver son SHA-256 et vérifier une restauration complète dans un PostgreSQL jetable sans réseau externe. Transférer le dump en binaire avec `docker cp`, sans redirection PowerShell du flux binaire. Comparer les empreintes des colonnes et fichiers existants avant/après migration ; les seules nouvelles colonnes et la révision Alembic sont vérifiées séparément. Préserver la clé administrateur existante. Les ressources temporaires de vérification sont distinctes des volumes de développement ; leur retrait ne doit jamais viser ces derniers.

Créer le premier compte depuis un terminal interactif :

```sh
docker compose exec api python -m app.admin create votre-identifiant --role admin
```

La commande demande un mot de passe de 15 à 128 caractères et sa confirmation, puis présente clé et URI privées à enregistrer dans une application TOTP. Elle vérifie un code courant avant création et affiche dix codes de récupération une seule fois ; les conserver séparément, hors ligne. Ces secrets sont montrés uniquement dans ce terminal, jamais dans la page web ou les journaux applicatifs.

Attendre le prochain code après l’enrôlement : celui utilisé pour configurer le facteur ne peut pas être réutilisé pour se connecter. Ouvrir <http://localhost:3000/fr/admin/login> ou <http://localhost:3000/en/admin/login>.

L’identifiant comporte 3 à 64 caractères ASCII minuscules : lettres, chiffres, point, tiret ou soulignement ; il commence par une lettre ou un chiffre. Les mots de passe ne sont ni tronqués ni nettoyés. La récupération remplace le TOTP, jamais le mot de passe.

### Gestion et récupération des comptes

```sh
docker compose exec api python -m app.admin create autre-identifiant --role editor
docker compose exec api python -m app.admin set-password votre-identifiant
docker compose exec api python -m app.admin reset-mfa votre-identifiant
docker compose exec api python -m app.admin set-role autre-identifiant --role recruiter
docker compose exec api python -m app.admin disable autre-identifiant
docker compose exec api python -m app.admin enable autre-identifiant
```

Ces commandes exigent l’accès opérateur au conteneur et à la base ; elles ne sont pas des routes publiques. Les mots de passe sont saisis masqués, jamais comme arguments. Les commandes refusent l’exécution non interactive afin de ne pas rediriger accidentellement des secrets vers des fichiers ou journaux.

Si l’application TOTP est perdue, utiliser un code de récupération, puis faire réinitialiser le facteur par la commande locale. Il n’existe pas de récupération par e-mail. Les révocations et la protection du dernier administrateur s’appliquent comme décrit ci-dessus.

`backend/admin.env.example` décrit les paramètres : par défaut, session de 8 heures au maximum, 30 minutes d’inactivité, et fenêtre de connexion de 15 minutes avec 10 tentatives par nom et 30 par réseau. Les noms et réseaux sont hachés dans les compteurs ; ceux de plus d’un jour sont nettoyés lors des tentatives suivantes.

### Gestion des contacts

Ouvrir « Demandes de contact » dans la navigation latérale (`/fr/admin/inquiries` ou `/en/admin/inquiries`). Filtrer la liste, ouvrir un nom pour lire le message et enregistrer Nouvelle, En cours ou Clôturée. Le sélecteur de langue conserve la demande affichée.

Si une autre session a changé le statut depuis l’ouverture, un avertissement affiche la valeur actuelle ; la vérifier avant de réessayer. Ces opérations n’envoient aucun e-mail. Les fonctionnalités non livrées restent indiquées dans la roadmap.

### Gestion des publications

Les comptes `admin` et `editor` voient « Publications », « Auteurs et catégories » et « Médias » dans la navigation latérale.

1. Dans « Publications », créer un article puis choisir la langue du contenu dans la barre d’actions. Titre, chapeau et contenu s’écrivent dans la zone centrale ; l’enregistrement est automatique et son état reste affiché. Le brouillon ne modifie jamais la version publique.
2. Dans le panneau, vérifier l’adresse proposée, choisir ou créer auteur et catégorie, importer ou choisir la couverture et son alternative. La liste de contrôle indique ce qui manque.
3. Prévisualiser, puis « Publier » : cocher la confirmation d’approbation et, si souhaité, la mise à la une, qui remplace la précédente dans la même langue.
4. « Autres actions » permet de mettre à la une ou non, retirer une version (son brouillon est conservé), archiver, restaurer et, pour une archive, supprimer définitivement (administrateurs uniquement).
5. La liste se filtre par titre, statut, catégorie et langue. Le catalogue indique l’usage des auteurs et catégories et permet de supprimer ceux qui ne sont plus utilisés.

La migration `0005` crée les six catégories de référence en français ; la migration `0006` renseigne leurs noms anglais fournis par le responsable et leurs adresses anglaises, validées par lui, seulement si ces champs étaient encore vides. Une version anglaise ne peut être publiée qu’avec une catégorie traduite ; l’éditeur signale les catégories sans traduction. Sauvegarder le volume `editorial-media` avec la base : une image référencée sans son fichier n’est plus servie.

### Vérifications et isolation des tests

Les tests n’utilisent jamais la base, les fichiers ni la capture d’e-mails du développement. Commandes générales : README [backend](../backend/README.md#checks) et [frontend](../frontend/README.md#checks).

- **Backend :** `pytest` recrée par les vraies migrations la base dédiée suffixée `_test` (`doelys_test`), uniquement sur un serveur local (`db`, `localhost`), puis la supprime en fin de session, succès ou échec ; après une interruption, la session suivante la remplace. Les fichiers vont dans des répertoires temporaires. `EMAIL_BACKEND=log` est imposé et tout appel réseau hors de la machine, Resend compris, est refusé. Les essais de migration vérifient la conservation des contacts/e-mails et des accès depuis les schémas antérieurs ; ils refusent une base non dédiée.
- **Navigateurs :** `scripts/test-admin.ps1` démarre une pile distincte et jetable (`compose.test.yaml`, projet `doelys-test`) : base `doelys_e2e`, volumes propres pour médias, CV et e-mails capturés, réseaux sans accès Internet, aucun port publié, clé de chiffrement administrateur nouvelle à chaque exécution, worker sans `backend/.env` et en envoi simulé. Seules les signatures ClamAV du développement sont lues, en lecture seule : démarrer une fois la pile de développement pour les obtenir.

```powershell
./scripts/test-admin.ps1
./scripts/test-admin.ps1 -PlaywrightArgs 'e2e/admin.spec.ts'
./scripts/test-admin.ps1 -CleanupOnly    # Après une interruption brutale
```

Le script supprime d’abord les restes d’une exécution précédente, construit et démarre la pile, crée 138 comptes aléatoires (administration, contacts, navigation, publications, newsletter, offres, candidatures, suivi des candidatures et tableau de bord, par langue et navigateur) et six demandes temporaires sans outbox ni envoi, puis lance Playwright. Un bloc `finally` supprime ensuite le manifeste privé `.cache/admin-tests/accounts.json` et toute la pile, volumes compris, que les tests aient réussi ou échoué. Une seule exécution à la fois : chacune remplace la pile de test.

Les comptes des modules restent distincts afin que leur connexion par récupération ne révoque pas les sessions d’une autre suite ; la navigation, les publications, les offres, les candidatures et leur suivi disposent chacun de leurs comptes, si bien que toute la suite s’exécute en une seule invocation sur les trois navigateurs. Des adresses réseau synthétiques distinctes évitent de partager les compteurs entre suites ; les limites API ne sont pas modifiées. Les tests exercent les vraies routes sans raccourci d’authentification.

Protections contre un nettoyage accidentel :
- le script de comptes refuse toute base autre que `doelys_e2e` sur l’hôte `db`, sans le jeton `test-only` de la pile de test ou sans l’autorisation explicite du script ;
- la suppression refuse tout projet autre que `doelys-test`, tout moteur Docker non local et tout volume sans l’étiquette `org.doelys.environment=test` ; le volume externe des signatures n’est jamais supprimé ;
- `compose.yaml` ne contient aucun service de test : aucune commande de test ne vise la pile de développement.

Captures et diagnostics restent dans `.cache/admin-tests/screenshots/` et `results/`, ignorés par Git. Ils peuvent contenir des valeurs affichées pendant un test, issues uniquement de comptes et données temporaires : les conserver localement.

Vérifier validation, erreurs, limites, accès entre rôles, absence de fuite dans DTO/journaux, rejeux/concurrence, expiration/révocation, CSRF, atomicité et conservation des e-mails. Playwright et axe-core contrôlent Chromium, Firefox et WebKit ; les tests de transport restent locaux.

Une régression de réflexion ARIA du Firefox fourni avec l’outil ferme la page quand un même document lit `aria-labelledby` depuis les deux contextes : celui de Playwright (recherche par rôle et par nom) et celui de la page (axe, `evaluate`). L’ordre n’y change rien.

Aucune règle d’accessibilité n’est désactivée pour la contourner :
- les tests de contacts lancent axe dans un onglet authentifié neuf, avant ces lectures (`frontend/e2e/inquiries.spec.ts`) ;
- ceux du tableau de bord ciblent leurs évaluations par CSS et lancent axe après un rechargement (`frontend/e2e/dashboard.spec.ts`).

Retirer ces contournements seulement après vérification d’une version corrigée.

### Maintenance des e-mails

Les abonnés sont dans `/{fr,en}/admin/newsletter`, avec recherche, filtres, preuve de consentement et désabonnement. Les campagnes se rédigent dans `/{fr,en}/admin/newsletter/campaigns` : choisir les langues, vérifier l’aperçu, demander un test, puis confirmer l’envoi immédiat ou programmé. L’écran de suivi propose pause/reprise et annulation selon l’état. Le contenu programmé n’est plus modifiable ; déprogrammer avant le lancement pour revenir au brouillon.

Compose active explicitement la capture locale dans le volume privé `mail-capture` du worker, uniquement avec `EMAIL_BACKEND=log` ; la configuration refuse de la combiner à Resend. Pour une recette manuelle, consulter les fichiers `.eml` depuis un terminal local, par exemple `docker compose exec worker sh -c 'ls -lt /var/lib/doelys/mail-capture'`, puis ouvrir le fichier choisi avec un lecteur e-mail local. Chaque fichier porte l’expéditeur et le Reply-To configurés, ainsi que l’en-tête `X-Doelys-Simulated: 1` ; rien ne quitte la machine. Il contient les liens fonctionnels de confirmation/désabonnement : ne pas les publier ni les copier dans les journaux. Les fichiers sont privés (0600) ; la règle de 24 heures est appliquée par le nettoyage central seulement s’il est activé. Les tests navigateur n’utilisent pas ce volume : la pile de test a sa propre capture, lue en lecture seule par Playwright et supprimée avec elle. La règle des demandes non confirmées est de 30 jours ; les abonnements actifs sont conservés jusqu’au désabonnement. En développement, ces purges restent désactivées.

Conserver `EMAIL_BACKEND=log` en développement et tests. L’outbox distingue `pending`, `sent` (accepté par le fournisseur) et `failed` après abandon des reprises automatiques. Une acceptation n’est pas une preuve de remise au destinataire.

Une fois la cause d’échec corrigée, remettre les e-mails abandonnés en file avec :

```sh
docker compose exec worker python -m app.worker --retry-failed
```

La commande conserve la clé, la copie du message et la date initiale. Elle exclut les rejets permanents et les fenêtres de 23 heures expirées : voir le [transport Resend](#transport-resend--lot-762). Ne pas activer un transport réel pour une vérification locale.

Avant ouverture réelle, traiter les [points ouverts](roadmap.md#points-ouverts), dont HTTPS, secrets, sauvegardes/restauration de la base avec la clé et politique de conservation. Cette procédure ne couvre aucun déploiement.
