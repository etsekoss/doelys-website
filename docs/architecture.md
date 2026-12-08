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

Next.js détient le jeton technique API ; aucun navigateur n’appelle directement FastAPI. Seul le worker reçoit la configuration Resend. La clé de chiffrement des facteurs administrateur est réservée à l’API, jamais passée à Next.js ou au worker. Les secrets locaux sont ignorés par Git et exclus des images.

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
| `images/` | Trois photos décoratives approuvées, optimisées avec `next/image` |
| `lib/` | Accès API exclusivement serveur, sécurité, navigation et animations |
| `proxy.ts` | Choix initial de la langue |
| `e2e/` | Parcours navigateur et contrôles d’accessibilité |

L’accueil, les pages légales et le contact sont générés à la compilation. Les pages Carrières et les offres individuelles, la liste et les pages des publications, leurs images et le sitemap sont rendus à chaque requête avec des données fraîches, sans reconstruction ni cache partagé. L’administration est rendue à chaque accès, sans cache partagé, avec `noindex` et sans entrée dans le sitemap.

Le menu Entreprise utilise une divulgation native, transformée en accordéon dans le dialogue mobile. Les destinations et profils sociaux sont centralisés. Le sélecteur de langue conserve la page équivalente, y compris le détail d’un contact privé. Le menu compact s’applique jusqu’à 1100 px pour éviter les débordements FR/EN.

Sur la vitrine, le composant `components/language-switch.tsx` reprend le dessin du sélecteur de l’administration : globe identique, code de l’autre langue, bordure fine suivant la couleur du texte. Il est utilisé dans la navigation, dans le footer et, jusqu’à 1100 px avec scripts, dans la barre à côté du bouton de menu et dans le dialogue mobile. Sans scripts, la navigation complète reste affichée avec son propre exemplaire. Chaque page fournit l’adresse de sa traduction (`translatedPath`) ; à défaut, le lien mène à l’accueil de l’autre langue. Les pages de confirmation et de désabonnement newsletter mènent volontairement à cet accueil, pour que leur jeton ne circule dans aucun autre lien.

La V9 reste la référence d’identité, complétée par les compositions et le footer approuvés. Les photos gardent leur ratio, sans retouche ni recadrage ; elles ne représentent pas les véritables bureaux ou collaborateurs de DOELYS. Restovaer reste un produit DOELYS, sans interface inventée.

Les animations partagent une horloge et ne tournent que lorsqu’elles sont visibles. Elles sont arrêtées sous 821 px, en préférence de mouvement réduit ou sur un appareil détecté trop lent ; une image fixe les remplace. La commande utilisateur reste disponible là où les animations sont actives.

Les formulaires fonctionnent sans JavaScript : contact sur une page dédiée, connexion rendue côté serveur, POST natifs pour déconnexion et traitement des contacts. Les pages privées attendent leurs données sans imposer de chargement dépendant des scripts. La limitation de la 404 sans scripts est suivie dans les [points ouverts](roadmap.md#points-ouverts). `cacheComponents` n’est pas activé : cette option avait perturbé les réponses 404.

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

Les sessions sont renouvelées à la connexion, révocables et soumises aux délais absolu et d’inactivité. Les limites par nom et empreinte réseau incluent les noms inconnus et sont partagées en PostgreSQL. Aucun compte par défaut ni inscription publique. Les changements de mot de passe, facteur, rôle ou état révoquent toutes les sessions. Le dernier administrateur actif ne peut pas être désactivé ou rétrogradé. L’expiration d’un accès ne supprime pas sa ligne en base : la politique de conservation reste à valider.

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

Chaque article déclare son canonical, les `hreflang` des seules traductions publiées (avec `x-default` vers le français s’il existe), les métadonnées Open Graph de type article et des données structurées `Article` dont le caractère `<` est échappé ; l’auteur y est une `Person` ou une `Organization` selon son type. Les recherches, filtres et pages suivantes restent accessibles mais portent `noindex, follow`. Sans traduction publiée, le lien de langue mène à la liste de l’autre langue avec `?translation=missing`, qui affiche une indication.

Le sitemap ajoute les traductions publiées lues dans `GET /v1/editorial/sitemap` (identifiant, langue, adresse et date de l’instantané, 10 000 entrées au maximum), regroupées par identité pour leurs alternatives linguistiques. Si l’API est indisponible, il conserve les pages fixes. Brouillons, prévisualisations, médias et administration n’y figurent jamais.

Les schémas détaillés sont générés dans OpenAPI et les contrats sont vérifiés par les tests locaux. Aucune publication ou identité d’auteur fictive n’est ajoutée aux données publiques par défaut.

## Newsletter, campagnes et événements e-mail

La migration additive `0008` crée abonnés, compteurs de demandes, campagnes FR/EN et événements de livraison. Elle généralise l’outbox sans remplacer les anciens identifiants, références de contact, statuts, tentatives ni identifiants fournisseur. `0009` ajoute une copie du contenu de chaque e-mail de test ; les tests déjà présents reprennent la version disponible au moment de la migration, leur contenu historique exact ne pouvant pas être reconstitué.

Les adresses sont nettoyées puis intégralement mises en minuscules, avec unicité PostgreSQL, sans équivalence propre à un fournisseur. Chaque demande exige consentement explicite et version connue, enregistre langue/date/empreinte réseau et reçoit la même réponse 202 pour éviter de révéler l’existence d’un abonné. Limite réseau configurable (5 demandes par heure par défaut, 100 dans Compose local) et au plus une confirmation par adresse en dix minutes, sous verrou transactionnel. États : `pending`, `active`, `unsubscribed`, `suppressed` ; seul `active` dans la langue choisie est éligible. Une réinscription exige de nouveau consentement et confirmation ; une adresse exclue par rebond/plainte reste exclue.

Les jetons aléatoires de 32 octets sont hachés SHA-256. La confirmation est à usage unique et expire après 48 heures. Son GET affiche seulement la page ; un POST explicite active l’abonnement. Le secret nécessaire à l’e-mail reste temporairement dans l’outbox, puis est effacé après acceptation ou exclusion de l’envoi. Le worker ignore les confirmations expirées. Le désabonnement est idempotent, sans compte, avec jeton par destinataire de campagne, conservé haché et révocable par effacement de l’abonné ; il reste valable pour permettre le retrait ultérieur. Les e-mails comportent lien visible et en-têtes `List-Unsubscribe` / `List-Unsubscribe-Post` ; le GET de `one-click` demande confirmation, son POST désabonne directement. Les pages personnelles sont sans cache, sans référent et hors indexation/sitemap. Next.js masque ces chemins et les arguments des Server Functions dans ses journaux de développement ; le futur proxy devra également masquer leurs paramètres.

Les comptes `admin` et `marketing` accèdent aux abonnés et campagnes avec `newsletter`. L’effacement définitif d’un abonné et la suppression d’une campagne en brouillon exigent en plus `newsletter_deletion`, réservée aux administrateurs. Les mutations exigent session, origine exacte et CSRF ; les écritures de campagne vérifient la révision attendue (409 si conflit). Les réponses privées n’exposent ni jetons, ni empreintes réseau. Le journal conserve acteur et identifiant, sans adresse ou contenu d’e-mail.

Chaque campagne possède deux versions activables séparément, composées avec les blocs éditoriaux validés. Aperçu HTML/texte et envois utilisent le même rendu avec texte échappé, liens validés et images de la médiathèque ; aucun HTML libre, pixel de suivi ou automatisation supplémentaire. L’aperçu utilise un iframe isolé sans scripts et des images authentifiées. Le rôle communication choisit des images existantes ; leur import exige `media`. Un e-mail de test est préfixé `[TEST]`, destiné à une seule adresse explicitement saisie et limité à dix demandes par campagne et par heure. Sa copie figée empêche les modifications du brouillon de changer l’envoi, ses reprises ou les images rendues publiques. Les images référencées par un brouillon, une copie programmée ou un test ne sont pas supprimables ; un test antérieur ne rend jamais publiques les nouvelles images d’un brouillon.

La programmation exige une confirmation explicite, un objet et du contenu valides pour chaque langue activée, avec alternatives d’images. La date doit préciser son fuseau, ne pas être passée et se situer au plus un an à l’avance ; l’interface utilise l’heure de Paris. Les copies sont figées jusqu’à déprogrammation. Le worker sélectionne les abonnés actifs au lancement, crée une ligne et un jeton par destinataire (contrainte unique campagne/abonné), puis revérifie état et langue juste avant envoi. États : `draft`, `scheduled`, `sending`, `paused`, `sent`, `cancelled` ; pause/reprise conservent copies et destinataires, annuler exclut les envois en attente. Un appel déjà transmis au transport ne peut pas être rappelé.

Les messages transactionnels restent prioritaires (priorité 0, campagnes 1). Le worker utilise `FOR UPDATE SKIP LOCKED`, une clé d’idempotence par ligne, des reprises exponentielles bornées et une pause entre destinataires (600 ms par défaut). Un 429 respecte `Retry-After` sans consommer une tentative. L’outbox ajoute `skipped` et `cancelled` à `pending`, `sent`, `failed`. Le suivi distingue accepté (`sent`), remis (`delivered`), échoué, exclu, annulé, rebond et plainte ; une campagne terminée n’implique pas que tous ses e-mails ont été remis. Après interruption au-delà de la fenêtre d’idempotence fournisseur, aucune absence de doublon ne peut être garantie.

Next.js relaie les événements bruts de `/webhooks/resend` vers l’API ; celle-ci vérifie HMAC Svix, identifiant et horodatage (tolérance de cinq minutes), puis déduplique en base. Sans `RESEND_WEBHOOK_SECRET`, elle refuse les événements (503). Remise, rebond et plainte sont pris en compte ; rebond/plainte excluent l’adresse et les messages en attente. Les événements d’identifiants fournisseur inconnus sont ignorés. Configuration Resend externe et envoi réel restent hors de la recette locale. Contrats détaillés : [OpenAPI](api/openapi.json). Corps de campagne : 512 Ko dans l’API, 600 Ko dans Next.js ; événements : 64 Ko. Les limites des contacts et petits formulaires ne changent pas.

Les formulaires de confirmation/désabonnement passent par `/{fr,en}/newsletter/submit`, avec lecture bornée à 2 Ko. Ils fonctionnent avec ou sans scripts. Une origine externe est refusée ; lorsque `no-referrer` rend l’origine d’une soumission native opaque, seuls les en-têtes navigateur indiquant une navigation depuis la même origine sont acceptés. Après POST natif, une redirection affiche un résultat sans propager le jeton ; ce résultat est un simple message d’interface et ne constitue jamais une preuve de consentement. Seule la base conserve l’état réel de l’abonnement.

## Offres et Carrières — lot 5.1

Le module ajoute uniquement `job_offers`, `job_translations` et un paramètre singleton `career_settings` par migration additive. Une offre possède une identité commune, une révision globale pour les écritures concurrentes, puis un brouillon et une copie publiée indépendants pour chaque langue. Intitulé, adresse, localisation, contrat et domaine sont des textes localisés ; description, missions et compétences utilisent les blocs éditoriaux existants, sans image ni import de fichier. L’éditeur propose les contrats CDI, CDD, Stage, Alternance et Freelance, traduits selon la langue du contenu, ainsi qu’Autre avec saisie libre. Les valeurs existantes sont conservées sans migration. Aucun catalogue de métiers ou d’offres fictives n’est prérempli.

Contrat : `/v1/admin/careers/offers` (liste/recherche/filtres et création), `/offers/{id}` (lecture et suppression d’une archive), `/offers/{id}/{locale}` (enregistrement), `/offers/{id}/{locale}/publish`, `/offers/{id}/{locale}/preview` et `/offers/{id}/{close,archive,restore}`. Les écritures exigent révision attendue, session et CSRF ; publication et changements d’état demandent une confirmation explicite. `careers` autorise administrateur et recruteur ; `career_deletion`, réservée à l’administrateur, autorise la suppression définitive d’une archive. Les erreurs suivent les contrats existants : 401/403/404/409/413/422/503. JSON borné à 512 Ko dans l’API et 600 Ko dans Next.js.

Enregistrer un brouillon ne modifie pas le public. Publier une langue exige l’approbation de cette version et tous les champs ainsi que les trois sections renseignés. Clôturer ou archiver retire toutes les versions du public, sans perdre les brouillons ; restaurer une archive revient au brouillon. Une nouvelle publication explicite peut rouvrir une offre clôturée. Les lectures serveur `/v1/careers/{locale}/offers`, `/offers/{slug}` et `/v1/careers/sitemap` exposent seulement les copies publiées d’offres ouvertes ; les anciennes adresses et offres retirées répondent 404. Aperçus, brouillons et administration restent authentifiés, sans cache et hors indexation.

`GET/PUT /v1/admin/careers/settings` gère le réglage de candidature spontanée, désactivé par défaut. Son activation devient disponible avec le formulaire du lot 5.2. Les pages FR/EN et le sitemap sont actualisés sans reconstruction ; les données structurées `JobPosting` restent à traiter séparément.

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

La réception valide insère dossier, événement initial et deux messages d’outbox dans une seule transaction. Une contrainte unique `(application_id, kind)` et le rejeu de soumission évitent la création de notifications en double. Les changements de statut et notes ne mettent aucun message en file. Le worker existant traite `application_acknowledgement` dans la langue reçue et `application_notification` avec lien vers la fiche protégée. Il n’envoie ni contenu candidat dans la notification interne, ni CV en pièce jointe. `RECRUITMENT_NOTIFICATION_EMAIL` configure le destinataire et le Reply-To ; vide, il reprend `NOTIFICATION_EMAIL`. `EMAIL_BACKEND=log` et les captures privées locales restent en place. Les reprises et clés d’idempotence sont celles de l’outbox existante ; une acceptation fournisseur n’est pas une preuve de remise. Les erreurs fournisseur des messages de candidature ne conservent que la classe d’exception, sans données personnelles.

L’effacement administratif exige confirmation explicite et révision courante. Il réutilise le marquage `deleting`, qui bloque le CV et les modifications avant suppression du fichier, puis du dossier, de ses notes et de son historique. Les lignes d’outbox conservées sont supprimées dès le marquage. Le verrouillage suit l’ordre outbox puis dossier, comme le worker : un envoi déjà commencé peut se terminer avant le marquage, mais aucun nouvel envoi ne démarre ensuite. Un e-mail déjà transmis ne peut pas être rappelé. En cas d’échec du stockage, la réponse `erasure_pending` invite l’administrateur à reprendre l’effacement ; la réconciliation opérateur existante peut aussi le terminer. Aucune durée ni purge automatique de candidature n’est activée ; les décisions de confidentialité restent dans la roadmap.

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

| Traitement | Données et finalité | Accès et effacement | Conservation effective |
|---|---|---|---|
| Contacts | Identité, e-mail, message, type, langue, réception, statut et empreinte réseau ; réponse et lutte contre les abus | Administrateur ; pas de suppression dans l’interface actuelle, suppression opérateur avec cascade outbox | Aucune purge automatique approuvée |
| Newsletter | Adresse normalisée, langue, consentement et dates, états, empreinte réseau, jetons hachés ; double confirmation et campagnes | Administrateur/communication ; effacement réservé à l’administrateur ; désabonnement sans compte | Demandes jamais confirmées : nettoyage après 30 jours ; autres états sans purge automatique ; un désabonnement n’efface pas le dossier |
| Candidatures | Identité, coordonnées et liens facultatifs, motivation, offre/contexte, CV, notice, notes et historique ; recrutement | Administrateur/recruteur ; effacement confirmé administrateur avec CV, historique, notes et outbox ; reprise après interruption | Aucune durée imposée, `erase_after` reste NULL |
| Comptes et sessions | Identifiant, rôle, hachage du mot de passe, TOTP chiffré, récupération et jetons hachés ; contrôle des accès | Opérateur local pour les comptes ; utilisateur pour sa session ; révocation lors de la maintenance | Délais d’accès de 8 h et 30 min d’inactivité par défaut ; pas de purge automatique des comptes, sessions expirées ou événements d’audit |
| Anti-abus et audit | Empreintes HMAC, compteurs, acteur/action/UUID/date ; prévention et traçabilité, sans copie des messages/notes | API et opérateur ; journal d’audit réservé aux administrateurs | Compteurs login/candidature anciens d’un jour nettoyés à la tentative suivante ; compteurs newsletter : 24 h par le worker ; durée d’audit à valider |
| E-mails et préférences | Outbox, éventuelles adresses de tests, captures locales et cookie d’affichage de la navigation | Worker/opérateur ; captures locales privées, aucun CV joint aux notifications | Captures locales : 24 h par le worker ; outbox sans purge générale ; préférence de navigation : cookie d’un an, sans identifiant de personne |

Les jetons de confirmation newsletter expirent après 48 h et sont consommés une fois. Les jetons de désabonnement sont opaques, réutilisables de façon idempotente et cessent d’identifier un abonné après effacement ; aucune durée maximale supplémentaire n’est imposée. L’outbox conserve temporairement un jeton clair pour composer l’e-mail, puis l’efface après acceptation de l’envoi ou exclusion de la file. Les messages en échec peuvent le conserver en attendant reprise : cet accès reste réservé au worker et à l’opérateur.

La notice publique décrit encore principalement le contact et affirme l’absence de cookies ; elle ne décrit pas complètement les traitements newsletter, recrutement et administration. Les durées, finalités, base juridique, destinataires et modalités d’exercice des droits doivent être validés puis alignés dans les deux langues avant ouverture publique. Ne pas modifier un texte approuvé ni activer une purge pour résoudre ce point sans décision du responsable.

### Configuration de production à arrêter

`compose.yaml` est une configuration de développement : HTTP local explicitement autorisé, jeton technique connu, PostgreSQL en `trust` avec un compte propriétaire et ports liés à la boucle locale. Ces valeurs ne conviennent pas à la production. La future configuration doit séparer les droits de migration, API et worker, fournir des secrets privés, HTTPS, sauvegardes chiffrées et procédures d’effacement/restauration, borner ressources et délais, et vérifier les montages persistants et le réseau ClamAV. Aucun serveur de production n’est consulté ici.

La CSP bloque objets, changement de base et encadrement, mais autorise encore les scripts en ligne ; aucune XSS exploitable n’en découle à elle seule. Une [CSP par nonce](https://nextjs.org/docs/app/guides/content-security-policy) impliquerait de revoir le rendu statique/dynamique et demande validation. HSTS doit être défini avec la terminaison HTTPS et le domaine réel ; `Permissions-Policy` et les restrictions de conteneur (`no-new-privileges`, capacités, système de fichiers et ressources) restent des durcissements à décider avec l’hébergement. Les avis applicatifs npm/Python ne couvrent pas les paquets système des futures images de production.

## Exploitation locale

### Première configuration

Depuis la racine, seulement si `backend/.env.admin` n’existe pas :

```powershell
./scripts/initialize-admin.ps1
docker compose up -d --build
```

Si la clé existe, la conserver ; le script refuse tout écrasement. Sauvegarder ce fichier privé avec la base : perdre ou remplacer la clé rend les secrets TOTP existants illisibles. Ne jamais coller son contenu dans une conversation ou un journal.

Après une évolution de `compose.yaml`, arrêter puis relancer tout ancien `docker compose --watch` : un observateur ancien peut garder une configuration en mémoire et recréer API/worker sans les nouveaux volumes, réseaux ou variables. Comparer les montages et paramètres effectifs au fichier courant ; une API saine au niveau SQL ne prouve pas l’accès au stockage ou à ClamAV. Recréer uniquement les conteneurs nécessaires avec les volumes existants ; ne jamais supprimer les volumes de développement pour corriger cette dérive.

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

Compose active explicitement la capture locale dans le volume privé `mail-capture` du worker, uniquement avec `EMAIL_BACKEND=log` ; la configuration refuse de la combiner à Resend. Pour une recette manuelle, consulter les fichiers `.eml` depuis un terminal local, par exemple `docker compose exec worker sh -c 'ls -lt /var/lib/doelys/mail-capture'`, puis ouvrir le fichier choisi avec un lecteur e-mail local. Il contient les liens fonctionnels de confirmation/désabonnement : ne pas les publier ni les copier dans les journaux. Les fichiers sont privés (0600) et purgés après 24 heures. Les tests navigateur n’utilisent pas ce volume : la pile de test a sa propre capture, lue en lecture seule par Playwright et supprimée avec elle. Les demandes jamais confirmées sont nettoyées après 30 jours ; la conservation des consentements confirmés reste à valider avant ouverture publique.

Conserver `EMAIL_BACKEND=log` en développement et tests. L’outbox distingue `pending`, `sent` (accepté par le fournisseur) et `failed` après abandon des reprises automatiques. Une acceptation n’est pas une preuve de remise au destinataire.

Une fois la cause d’échec corrigée, remettre les e-mails abandonnés en file avec :

```sh
docker compose exec worker python -m app.worker --retry-failed
```

La fenêtre de déduplication fournisseur des clés d’idempotence est limitée ; ne pas garantir l’absence de doublon après une interruption qui la dépasse. Ne pas activer un transport réel pour une vérification locale.

Avant ouverture réelle, traiter les [points ouverts](roadmap.md#points-ouverts), dont HTTPS, secrets, sauvegardes/restauration de la base avec la clé et politique de conservation. Cette procédure ne couvre aucun déploiement.
