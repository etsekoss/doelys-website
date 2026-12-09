# Roadmap

Périmètre fonctionnel approuvé du site institutionnel, état de réalisation et fonctionnalités prévues. Les décisions techniques, la sécurité et les procédures sont centralisées dans [architecture.md](architecture.md).

Le socle reste Next.js / FastAPI / PostgreSQL / Docker Compose / worker / Resend. Le développement et les vérifications sont locaux. Aucun commit, push ni déploiement sans autorisation explicite. Les résultats des tests et propositions de commits sont communiqués dans la conversation.

## État et ordre de réalisation

Le responsable confirme au démarrage du lot 9 que le site est en production et que les dépôts sont synchronisés sur `main`. Ce lot reste exclusivement local ; il ne vérifie ni ne modifie la configuration distante.

| Étape | Périmètre | État |
|---|---|---|
| Cadrage | Architecture, sécurité, langues et séparation public/privé | Validé |
| 1 | Comptes, double authentification, sessions, permissions et audit | Socle technique validé après recette du responsable |
| 2 | Navigation, footer, pages vides et gestion des contacts | Réalisé ; recette locale terminée par le responsable |
| 3 | Publications et médias éditoriaux | Réalisé ; recette locale terminée par le responsable |
| 4 | Newsletter, outbox généralisée et gestion des campagnes | Réalisé ; recette locale terminée par le responsable |
| 5.1 | Page Carrières et gestion des offres d’emploi et de stage | Validé et commité par le responsable |
| 5.2 | Réception publique des candidatures et stockage privé sécurisé des CV | Validé et commité par le responsable |
| 5.3 | Gestion administrative des candidatures, statuts, notes et notifications | Validé et commité par le responsable |
| 6 | Refonte UX/UI du back-office à partir de la maquette validée, par sous-lots (les campagnes newsletter, prévues initialement ici, ont été intégrées au lot 4) | Terminé |
| 6.2 | Structure générale de l’administration : navigation latérale groupée et réductible, menu mobile, en-tête avec fil d’Ariane, profil, langue, retour au site et déconnexion | Validé et commité par le responsable |
| 6.3 | Nouveau tableau de bord : indicateurs, graphique d’activité, éléments à traiter, activité récente, actions rapides ; pages dédiées « Mon compte et ma session » et « Journal de sécurité » | Validé et commité par le responsable |
| 6.4 | Harmonisation UX/UI des interfaces administratives sur le modèle du tableau de bord : en-têtes, boutons, tableaux, recherche et filtres, pagination, statuts, menus d’actions, confirmations, états vides et messages | Validé et commité par le responsable |
| 6.5 | Dernières corrections de la vitrine publique : sélecteur de langue harmonisé avec l’administration, nouveau texte « À propos de DOELYS », vérification des contenus validés et contrôles ergonomiques | Validé et commité par le responsable |
| 7 | Stabilisation avant production : recette transversale et préparation de l’exploitation, par sous-lots | En cours |
| 7.1 | Isolation des tests (base, fichiers, e-mails et réseau dédiés, protections contre un nettoyage accidentel) et nettoyage des données de test de la base de développement | Réalisé : tests isolés ; données de test et contenus fictifs retirés de la base de développement le 2026-12-08 après validation de l’inventaire et sauvegarde ; validé et commité par le responsable |
| 7.2 | Recette complète de la vitrine, de l’administration et du backend dans les environnements de test isolés | Validé et commité par le responsable |
| 7.3.1 | Audit de sécurité et confidentialité, corrections locales et vérifications isolées | Validé par le responsable ; configuration de production encore ouverte |
| 7.3.2 | Cycle de vie des données personnelles | Choix techniques et fonctionnalités validés par le responsable ; purges désactivées en développement |
| 7.3.3 | Politique de confidentialité FR/EN | Choix techniques et fonctionnalités validés par le responsable ; décisions juridiques et publication à valider avant production |
| 7.4 | Architecture, qualité du code et maintenabilité | Validé et commité par le responsable |
| 7.5 | SEO technique, partage, données structurées, accessibilité WCAG 2.2 AA et performances | Audit et corrections localisées réalisés ; validation du responsable attendue ; aucune évolution métier ni refonte graphique |
| 7.6.1 | Système de modèles d’e-mails : neuf modèles V1 FR/EN, versions texte, expéditeurs et adresses de réponse configurables, exemples de recette | Réalisé en local, sans envoi réel ; validation du responsable attendue |
| 7.6.2 | Transport Resend : deux clés par domaine, reprises durables, budget partagé et webhooks signés | Implémenté localement avec API simulée ; migration 0014 appliquée après sauvegarde vérifiée, activation réelle et validation du responsable attendues |
| 7.6.4 | Corrections de recette newsletter : normalisation monoligne FR/EN, erreurs par champ et arrêt des sauvegardes répétées après 422 | Corrections locales ; validation du responsable attendue ; tests et envois exclusivement simulés dans les environnements isolés |
| Préparation de production | Compose autonome, images, secrets par service, PostgreSQL SCRAM, Nginx/HTTPS et procédures d’exploitation | Préparé et vérifié localement dans une pile isolée ; aucune connexion au VPS ni publication ; opérations serveur réservées au propriétaire |
| 9 | Remplacement des mentions légales et de la politique de confidentialité FR/EN, sans modification métier | Français fourni intégré ; traduction anglaise et rendu local à valider ; réserves juridiques conservées |

Le lot 7.6.1 est décrit dans [l’architecture](architecture.md#modèles-de-mails--lot-761) et les [contenus](contenus.md#modèles-de-mails-v1) : aucun déclencheur, type d’outbox ni migration n’est ajouté, et aucun e-mail réel n’est envoyé. Le lot 7.4 est validé et commité dans `8da3654`. Le lot 7.5 est décrit dans [l’architecture](architecture.md#référencement-partage-et-accessibilité--lot-75) ; seuls les titres de l’accueil ont changé parmi les textes, avec l’accord du responsable. Le lot 7.3 est validé et commité dans `44e0537`. La migration `0013` est appliquée à la base de développement après sauvegarde locale vérifiée par restauration isolée. Les purges restent désactivées et les e-mails simulés. L’inventaire juridique demeure dans les [points ouverts](#avant-mise-en-ligne) et dans [l’architecture](architecture.md#informations-juridiques-avant-publication).

Chaque module doit être administrable et vérifié avant d’être considéré comme terminé. Les tests pertinents accompagnent chaque évolution ; ils ne sont pas reportés à la recette finale.

## Règles communes

- Conserver les applications existantes et leur indépendance. Toute dépendance ou infrastructure supplémentaire doit répondre à un besoin technique justifié.
- Conserver Marine & Arctic Blue, logo provisoire, typographie et globe approuvés. Ne pas inventer de clients, chiffres, témoignages, fonctionnalités produit, articles ou offres.
- Utiliser les trois photos validées, sans retouche ni recadrage, comme illustrations décoratives. Elles ne représentent pas les véritables bureaux ou collaborateurs de DOELYS.
- Préférer des compositions éditoriales compactes et variées, avec sections adaptées au contenu, plutôt que des cartes SaaS génériques ou de grands espaces vides.
- Préserver responsive, accessibilité clavier, performances, réduction des mouvements et SEO. Garder les traductions, formulaires, métadonnées et erreurs dans les deux langues.
- Conserver le sens et les formulations françaises approuvées ; ne publier aucune proposition anglaise avant approbation. Référence unique : [contenus](contenus.md).
- Les données administratives, brouillons et documents candidats ne doivent jamais être publics. Vérifier les permissions dans l’API, même si le lien est masqué.
- Affiner progressivement le back-office avec une navigation latérale structurée, sans liens fictifs vers des modules non livrés.

## Navigation, vitrine et footer

L’ordre de l’accueil est Accueil, Nos expertises, À propos de DOELYS, Nos produits, Travailler avec nous, puis Parlons de votre projet. Les photos accompagnent respectivement expertises, présentation et collaboration. Restovaer est un produit DOELYS, avec son lien de découverte et des captures réelles seulement si disponibles. Le parcours de contact est conservé.

Le menu principal contient Nos expertises, Nos produits, Publications, Entreprise, langue et Contact. Le sélecteur de langue reprend la présentation de l’administration (globe, EN sur la version française et FR sur la version anglaise, bordure fine) dans l’en-tête et le footer ; sous 1100 px, il reste visible à côté du bouton de menu. Entreprise regroupe À propos de DOELYS, Travailler avec nous et Carrières. Les deux premières entrées rejoignent les sections existantes. La divulgation est utilisable au clic, au clavier et avec Échap ; le mobile utilise un accordéon.

Le footer reprend la maquette approuvée en quatre colonnes :

- DOELYS : logo, signature et newsletter compacte.
- Expertises : architecture data, ingénierie des données, modernisation des systèmes, analytique et décision, intelligence artificielle, gouvernance et qualité des données.
- Produits et ressources : Restovaer et Publications.
- Entreprise : À propos de DOELYS, Travailler avec nous, Carrières et Nous contacter.

Conserver bandeau contact, langue, copyright, mentions légales et confidentialité. Préparer Instagram, Facebook, TikTok et YouTube avec URL centralisées ; afficher les icônes uniquement lorsque des URL officielles valides sont fournies. S’inspirer de la simplicité du menu Cohere, de la structure du footer Dropbox et de la newsletter compacte ClickHouse, en gardant l’identité DOELYS.

Aucune destination factice. Publications et Carrières ont des états vides FR/EN tant que leurs contenus réels ne sont pas publiés. Le footer contient désormais le formulaire newsletter fonctionnel. En local, les e-mails sont simulés ; une demande d’inscription ne devient active qu’après confirmation.

## Administration

L’accès est local, avec mots de passe Argon2id, TOTP obligatoire, récupération à usage unique et sessions opaques révocables. Quatre rôles : administrateur, éditeur, communication et recrutement. Les contacts sont réservés à l’administrateur. Contrats et permissions : [Architecture, sécurité et exploitation](architecture.md).

L’administration doit permettre progressivement de gérer publications/catégories, brouillons et traductions, images/médias, abonnés et campagnes, offres, candidatures/CV et demandes de contact, sans modifier le code source.

Le lot 6.2 applique la structure de la maquette validée à tout l’espace connecté.

- **Barre latérale bleu marine :** logo DOELYS et icônes cohérentes ; la rubrique active est signalée visuellement et pour les technologies d’assistance.
- **Groupes :** Relations (demandes de contact), Contenus (publications, auteurs et catégories, médias), Communication (abonnés, campagnes), Recrutement (offres, candidatures) et Administration (journal de sécurité). Seuls les modules livrés et autorisés par les permissions existantes apparaissent ; un groupe vide est masqué.
- **Réduction :** la barre se réduit aux icônes, avec des infobulles au survol et au clavier. La préférence est mémorisée dans le navigateur. Sous 900 px, la navigation s’ouvre dans un panneau latéral escamotable.
- **En-tête :** fil d’Ariane dynamique, retour au site public, sélecteur de langue et menu de profil (nom, rôle, accès au compte et à la session, déconnexion sécurisée).

La recherche globale, les notifications et les badges de compteurs de la navigation ne sont pas développés ; aucun contrôle factice n’est affiché.

Le lot 6.3 remplace l’ancienne vue d’ensemble par le tableau de bord de la maquette. Toutes les valeurs proviennent de la base ; chaque bloc ne montre que les modules autorisés au rôle connecté. Les statistiques de fréquentation du site ne sont pas intégrées.

- **Indicateurs principaux :** demandes de contact, publications publiées, abonnés actifs à la newsletter, offres ouvertes et candidatures reçues.
  - Demandes et candidatures : nombre reçu sur la période, comparé à la période précédente de même durée. Le pourcentage n’apparaît que si la période précédente compte au moins un élément ; sinon, un texte factuel l’indique.
  - Publications et abonnés : total actuel, avec le nombre de nouveaux éléments sur la période.
  - Offres ouvertes : total actuel, sans variation. La date de publication d’une offre est remplacée à chaque republication, ce qui fausserait le calcul.
  - Chaque carte précise sa portée : « Reçues sur les N derniers jours » pour une valeur de la période, « Actuellement… » pour un état actuel.
- **Activité globale :** graphique à quatre courbes (nouvelles demandes de contact, nouvelles publications, nouveaux abonnements confirmés, nouvelles candidatures).
  - Fonctions : sélecteur 7, 30 ou 90 jours, légende pour masquer ou afficher chaque série, infobulle avec la date et les valeurs, parcours au clavier, tableau des données.
  - Isoler une série : double-clic, Maj + clic ou Maj + Entrée sur la légende. L’axe s’adapte alors aux séries de faible amplitude ; le même geste réaffiche toutes les séries.
  - La légende sous le graphique est la seule légende.
  - Les jours sans activité valent zéro.
- **À traiter :** demandes de contact nouvelles, candidatures reçues non examinées et brouillons de publications. Chaque élément ouvre la liste correspondante déjà filtrée.
- **Dernières activités :** les cinq derniers événements enregistrés par les modules, du plus récent au plus ancien, chacun relié à sa fiche. Sur ordinateur, ce bloc a la hauteur du graphique.
  - Événements : demande reçue, candidature reçue, publication publiée, offre publiée, abonnement confirmé, campagne envoyée.
  - Ils sont lus dans les tables existantes, sans nouveau journal.
- **Couleurs :** une couleur par module, la même pour les cartes, les courbes, « À traiter » et les activités. Relations en bleu, Contenus en violet, Communication en rose, Recrutement en orange.
- **Actions rapides :** bandeau horizontal en bas de page avec « Créer une publication », « Créer une campagne » et « Créer une offre ». Chaque action n’apparaît qu’avec la permission requise et ouvre directement l’espace de rédaction.
- **Mon compte et ma session :** page dédiée, ouverte depuis le menu de profil. Elle regroupe les informations du compte et de la session, la déconnexion et « Déconnecter toutes mes sessions ».
- **Journal de sécurité :** page dédiée, ouverte depuis la navigation. Elle reprend le journal d’audit existant, réservé aux rôles qui ont la permission correspondante.

Le lot 6.4 applique l’identité visuelle du tableau de bord à toutes les interfaces de gestion, sans nouvelle fonctionnalité ni changement du backend, des données ou des permissions.

- **En-têtes :** un titre par page, une courte introduction lorsqu’elle existait, le bouton de création en haut à droite (« Nouvel article », « Nouvelle campagne », « Nouvelle offre », « Ajouter une image »). Les surtitres en capitales sont retirés : le fil d’Ariane situe déjà la page. Les fiches de détail affichent un lien de retour, leur statut et leur date.
- **Listes de gestion :** tableaux à colonnes explicites pour les demandes de contact, publications, abonnés, campagnes, offres, candidatures et le journal de sécurité. Barre de recherche et de filtres commune au-dessus, nombre de résultats, pagination en bas (masquée quand tout tient sur une page). Sur petit écran, le tableau défile dans sa zone sans élargir la page.
- **Actions par ligne :** bouton à trois points (« Actions pour … » pour les technologies d’assistance) ouvrant un menu court ; les actions irréversibles (archiver, supprimer définitivement, désabonner, effacer, supprimer une image) demandent une confirmation dans une fenêtre, avec l’action principale puis « Annuler ».
- **Statuts :** pastilles communes à tous les modules ; le libellé porte le sens, un repère de forme et la couleur le renforcent (sans vert).
- **Auteurs et catégories :** une section par type, bouton d’ajout en haut à droite, une ligne par entrée qui déplie son formulaire et la suppression des éléments inutilisés.
- **Médias :** import en haut à droite, une carte par image avec son menu d’actions.
- **Messages :** informations et succès en bleu, erreurs en rouge, avec une icône ; états vides et pages d’erreur ou d’accès refusé sur un même modèle.
- **Espaces de rédaction :** barre d’actions, panneaux, boutons, champs et fenêtres harmonisés par les styles seulement ; le fonctionnement des éditeurs est inchangé.

La recherche globale, les notifications et la gestion des utilisateurs restent hors périmètre.

## Publications et médias

La page indépendante comprend une publication à la une, une liste structurée, une recherche, un filtre par catégorie, une pagination, les pages d’articles et des suggestions associées. Au maximum une publication est mise à la une par langue. Aucune fausse une ni suggestion si aucun article n’est publié.

Catégories de référence : Ingénierie des données ; Architecture et infrastructures ; Intelligence artificielle ; Analyses et perspectives ; Actualités DOELYS ; Retours d’expérience. Noms anglais fournis par le responsable : Data Engineering ; Architecture & Infrastructure ; Artificial Intelligence ; Insights & Perspectives ; DOELYS News ; Lessons Learned. Adresses anglaises validées le 7 décembre 2026 : `data-engineering`, `architecture-infrastructure`, `artificial-intelligence`, `insights-perspectives`, `doelys-news`, `lessons-learned`.

Chaque article possède titre, description, couverture et alternative, auteur, catégorie, date de publication, contenu structuré et métadonnées SEO. Auteurs (personne ou organisation), catégories et médias sont administrables. DOELYS signe en tant qu’auteur institutionnel de type organisation.

L’espace de rédaction offre une zone d’écriture centrale avec barre d’outils, un panneau latéral de réglages et une barre d’actions accessible. Il propose la mise en forme en ligne, les titres, listes, citations, liens, images importées directement, tableaux, code coloré et le réordonnancement des blocs. S’y ajoutent l’enregistrement automatique avec indicateur, la protection contre la perte de modifications, un aperçu fidèle, des adresses et champs SEO proposés à partir du titre et de la description, la création d’auteurs et de catégories sans quitter l’éditeur et des erreurs affichées au niveau des champs. Statuts par langue : brouillon, publié, modifications non publiées, archivé.

Gestion : modifier, retirer, mettre ou non à la une, archiver et restaurer ; suppression définitive d’une publication archivée, réservée aux administrateurs, après confirmation et résumé de ses dépendances ; suppression des auteurs et catégories inutilisés ; recherche et filtres par statut, catégorie et langue. Une adresse publiée modifiée est redirigée définitivement vers la nouvelle par un code 308, retenu par le responsable.

Une identité commune relie les versions FR/EN, avec slugs et statuts distincts. Préserver la version publique pendant l’édition d’un nouveau brouillon. Une traduction incomplète ou non approuvée reste privée ; si la traduction équivalente n’est pas publiée, le sélecteur rejoint la liste dans l’autre langue avec une indication adaptée.

PostgreSQL conserve les contenus administrables. Les nouvelles pages alimentées par ces contenus sont rendues côté serveur avec des données fraîches, sans reconstruction ni cache partagé initialement. Recherche et pagination restent dans PostgreSQL ; tout cache futur exige mesure et invalidation explicite.

Le corps utilise des blocs validés : paragraphes et citations avec gras, italique, code et liens, titres, listes, images avec alternatives, code et tableaux. L’éditeur refuse HTML libre, scripts et protocoles dangereux ; le rendu échappe le texte. Les lectures publiques n’exposent que les versions publiées et leurs champs publics ; brouillons, prévisualisations et médias non publiés restent authentifiés et hors sitemap/cache.

Validation : créer, publier et retirer sans build ; recherche et filtres combinés ; refus d’accès aux brouillons/médias privés ; contrôles XSS, métadonnées, canonical, hreflang, sitemap et données structurées. Introduire les seules dépendances nécessaires à la validation des images et au stockage éditorial.

## Newsletter et e-mails

Intégrer uniquement le formulaire compact du footer avec le [texte fourni](contenus.md#newsletter), sans grande section indépendante.

Exiger adresse e-mail et consentement explicite non précoché, puis double confirmation par e-mail. Conserver version du consentement, date, langue et confirmation. Dédoublonner les adresses selon une politique documentée et une contrainte unique ; ne pas inventer d’équivalences propres aux fournisseurs. Les réponses publiques ne révèlent pas l’inscription d’une adresse.

Les états proposés sont `pending`, `active`, `unsubscribed` et `suppressed`. Une nouvelle demande après désabonnement exige un nouveau consentement et une confirmation. Seuls les abonnés confirmés peuvent recevoir une campagne.

Les jetons aléatoires sont hachés, limités dans le temps et à usage unique. La confirmation affiche une page avant l’action pour éviter une activation par un robot de prévisualisation. Le désabonnement fonctionne sans compte, avec jeton opaque révocable et traitement idempotent ; exclure immédiatement les envois encore en attente. Un appel déjà transmis au fournisseur ne peut pas être rappelé. Prévoir lien visible et en-têtes de désabonnement adaptés.

Généraliser l’outbox par migration additive en préservant les anciennes lignes, références de contact et clés d’idempotence. Les e-mails de contact et de candidature sont prioritaires. Chaque destinataire de campagne possède état et clé propres, sans liste exposée dans To/Cc. Le worker revérifie l’abonnement juste avant envoi et gère reprises, limitation fournisseur, pause et reprise.

`EMAIL_BACKEND=log` reste le défaut local. Un dispositif local explicitement activé, exclu de production, donnera accès aux liens de confirmation de test sans divulguer leurs secrets dans les journaux généraux. Préparer Resend n’autorise aucun envoi réel.

Validation : absence de consentement, jetons expirés/rejoués, réinscription, doublons et concurrence, désabonnement, reprise du worker, panne du fournisseur sans faux message de confirmation et conservation des e-mails de contact. Tester le transport avec un faux serveur local, jamais un destinataire réel.

Tous les e-mails suivent les [modèles V1 validés](contenus.md#modèles-de-mails-v1). Leur rendu dans les vrais clients de messagerie sera vérifié avec le transport réel (lot 7.6.2).

## Carrières, candidatures et CV

Le lot 5.1 est limité à la page Carrières publique (introduction et arguments fournis par le responsable, opportunités publiées, pages individuelles) et à la gestion FR/EN des offres : création, rédaction Tiptap, aperçu privé, publication, clôture, archivage/restauration, recherche/filtres et suppression d’une archive par un administrateur. Le rôle recruteur peut gérer les offres sans pouvoir les supprimer définitivement. Une traduction est publiée seulement après son approbation explicite. Les brouillons et offres clôturées/archivées ne sont pas publics ; restaurer ne republie rien. Aucune offre réelle ou fictive n’est ajoutée par défaut.

Le lot 5.2 active « Postuler » sur les offres ouvertes et permet d’activer ou désactiver la candidature spontanée depuis les réglages. Le formulaire commun FR/EN, sans compte, exige prénom, nom, e-mail, CV PDF de 5 Mo maximum et prise de connaissance des règles de confidentialité ; téléphone, lettre de motivation libre, LinkedIn, portfolio/GitHub et, pour une candidature spontanée, poste/domaine recherché sont facultatifs. Les textes français de la page Carrières restent inchangés ; les nouveaux libellés et propositions anglaises sont référencés dans [contenus](contenus.md#candidatures--lot-52).

La réception enregistre une candidature « Reçue » après validation des champs, de la disponibilité de l’offre ou du réglage spontané, du PDF et du contrôle antivirus. Le stockage privé persistant est distinct de la médiathèque. Limites de soumission, refus des fichiers actifs/chiffrés, accès autorisé aux documents, nettoyage et mécanismes d’effacement sont décrits dans [architecture](architecture.md#réception-des-candidatures--lot-52).

Le lot 5.3 ajoute « Candidatures » sous « Offres » pour les administrateurs et recruteurs : recherche par nom, prénom ou e-mail, filtres offre/statut/type, compteurs réels et pagination. La fiche donne accès aux informations reçues, aux liens professionnels, au CV privé, aux notes internes et à l’historique des statuts. Les six statuts sont Reçue, En cours d’examen, Présélectionnée, Entretien, Retenue et Non retenue. Un changement de statut ne déclenche jamais d’e-mail. Les modifications concurrentes sont détectées avant écrasement.

Chaque nouvelle réception met en file un accusé dans la langue du candidat et une notification interne vers une adresse configurable, avec lien vers la fiche protégée et sans CV joint. Les candidatures antérieures ne déclenchent aucun envoi rétroactif. Les e-mails restent simulés en local. L’effacement définitif exige un administrateur et une confirmation explicite ; il supprime dossier, CV, notes, historique et e-mails conservés en file. Aucune durée de conservation n’est imposée. Le calendrier d’entretiens, la messagerie interne, le classement ou l’analyse automatique, les notifications de statut et l’espace candidat restent exclus. Arrêt après le lot 5.3 pour validation locale, sans refonte globale du back-office.

Présenter la philosophie de travail approuvée, offres d’emploi, stages et alternances réels, pages individuelles, fermeture d’une offre, candidatures ciblées et spontanées. Prévoir brouillons/publication FR/EN, formulaires, dépôt sécurisé, confirmation de réception et traitement des dossiers dans l’administration. Une page sans offre reste transparente ; tout nouveau texte de philosophie demande validation.

Séparer médias éditoriaux et documents candidats dans les métadonnées, volumes et routes. Les CV PDF de 5 Mo au maximum sont privés : jamais dans `frontend/public`, une URL publique, `next/image`, le sitemap, un cache partagé ou une pièce jointe aux notifications.

Vérifier extension, contenu, structure et taille pendant la lecture, utiliser des noms générés et contrôler les PDF chiffrés ou à contenu actif selon les règles retenues. Ajouter quarantaine et ClamAV dans Docker local, seul service supplémentaire approuvé. Le document reste inaccessible si l’analyse est absente, échoue ou détecte une menace. Distinguer reçu, en analyse, accepté et rejeté ; ne pas annoncer un CV validé avant analyse.

Le téléchargement exige une session autorisée à chaque accès, `Cache-Control: no-store` et `Content-Disposition: attachment`. Prévoir stockage local par volumes, nettoyage des orphelins et purge contrôlée lors d’une suppression métier. Stockage, chiffrement des sauvegardes et restauration en production seront arrêtés avec l’hébergement avant ouverture réelle.

Validation : offre fermée, fichier falsifié/trop gros/malveillant/non analysé, identifiant privé connu, panne et reprise, purge, absence de fuite et données JobPosting uniquement sur offres publiques adaptées. Champs candidats et conservation restent dans les [points ouverts](#points-ouverts).

## Campagnes

Le back-office permet brouillon FR/EN, composition, aperçu, envoi de test simulé, choix de langue, récapitulatif des destinataires, lancement explicite, suivi, pause et reprise. Figer le contenu envoyé pour garder les reprises cohérentes. Aucun pixel de suivi, segmentation avancée ni automatisation marketing non demandée.

Vérifier signature et déduplication des événements Resend de remise, rebond et plainte avec des événements locaux ; aucune configuration de service externe pendant ce développement.

Validation : abonnés actifs et langue choisie, destinataires isolés, lancement concurrent, désabonnement en campagne, redémarrage du worker, 429/5xx/timeouts, événements valides/invalides/rejoués et priorité des contacts. Ne pas promettre la remise d’un message seulement accepté par le fournisseur. Les clés d’idempotence fournisseur ont une fenêtre limitée : ne pas garantir l’absence de doublon après son expiration.

## Dépendances et recette finale

L’authentification existante utilise les dépendances verrouillées du backend. Introduire au moment utile une bibliothèque de validation d’images, une lecture multipart bornée et un inspecteur PDF si nécessaires ; vérifier versions, compatibilité Python et licences avant ajout. Aucun CMS externe, Redis, Celery ou nouveau moteur de recherche n’est prévu.

Adapter les limites des corps de requête à chaque parcours, avec lecture bornée, sans appliquer la même limite aux petits formulaires et aux transferts de fichiers.

La recette finale couvre harmonisation graphique, clavier, FR/EN, accessibilité, SEO, mesures de performance, redémarrage Compose, migrations depuis les schémas antérieurs avec données et restauration dans un environnement de test. Vérifier lint, types, compilation, tests backend, production et navigateurs. Les opérations destructives de recette restent confinées aux bases et volumes de test identifiés.

La publication exige la résolution des [points ouverts](#points-ouverts), la validation des contenus, HTTPS/secrets, hébergement, sauvegardes, règles de conservation et configuration Resend. Elle n’est pas comprise dans le développement local.

## Points ouverts

Retirer les questions une fois tranchées et mettre à jour la référence concernée. Ne pas créer de compte rendu séparé.

### Contenus et validations

- Valider les textes d’interface et propositions anglaises signalés dans les [contenus](contenus.md). Une validation technique ne vaut pas approbation de toutes les formulations.
- Fournir les profils sociaux officiels, premiers articles/auteurs et offres réelles. Aucun contenu fictif ne doit devenir public.
- Préciser puis valider les consentements et confirmations newsletter/candidatures avant ouverture des modules.
- Fournir le logo final, la police définitive et les captures réelles de Restovaer si disponibles. Le visuel de marque actuel ne constitue pas une capture du produit.
- Valider ou remplacer l’image de partage provisoire et, le cas échéant, les descriptions proposées pour les pages légales (voir [métadonnées et partage](contenus.md#métadonnées-et-partage)). Le logo définitif permettra d’ajouter `logo` aux données `Organization` et un `favicon.ico`. Dans les e-mails, il remplacera le logotype texte à un seul endroit (`brand_mark`).
- Modèles d’e-mails (voir [contenus](contenus.md#modèles-de-mails-v1)) :
  - valider les textes ajoutés : variante de candidature spontanée, libellés de la notification de contact, type « Candidature spontanée » et mention d’envoi de test ;
  - confirmer les objets, repris des titres des maquettes sans « DOELYS | », et le nom d’expéditeur « DOELYS » commun à tous les canaux ;
  - arrêter le nom de la rubrique « Perspectives », provisoire ;
  - la maquette anglaise écrit « enquiry » (anglais britannique), alors que la référence est l’anglais américain (« inquiry ») : la formulation validée est conservée jusqu’à décision ;
  - « pour le poste de {intitulé} » donne « de Architecte… » devant une voyelle : choisir entre élision automatique (« d’ »), reformulation ou intitulés adaptés. Le texte validé est conservé tel quel.

### Fonctionnement à préciser

- Maintenabilité : les [limites de volumétrie et de CI](architecture.md#limites-à-traiter-selon-les-volumes-et-lexploitation) sont priorisées dans l’architecture. Une purge par lots et l’extension de la CI aux navigateurs/scanner demandent une proposition et un arbitrage ; aucune infrastructure ou refonte supplémentaire n’est engagée au lot 7.4.

- Le backend accepte le type `quote`, mais les champs propres à une demande de devis ne sont pas définis. Le formulaire public reste un contact.
- Les limites retenues sont celles du cahier des charges : nom de 2 à 120 caractères et message de 10 à 3 000 caractères. La V9 conserve des valeurs différentes ; harmoniser cette référence lors d’une révision autorisée.
- 404 sans JavaScript : le défaut natif Next.js 16.5.0 demeure hors du proxy, mais le vhost de production fourni le contourne pour les documents publics avec une page de secours interne réutilisant les textes et composants existants (404 réelle, FR/EN, `noindex`). Les routes privées, mutations et médias ne sont pas interceptés. La mise en ligne exige ce vhost ; retirer le secours seulement après correction amont et nouvelle recette. Aucun déplacement de la racine `[locale]`, patch de dépendance ni option expérimentale n’est engagé.
- Offres d’emploi : publier des données `JobPosting` exigerait de nouveaux champs structurés validés (pays et région, télétravail et pays autorisés, type de contrat normalisé, date de fin de diffusion, rémunération facultative). Le lieu et le contrat actuels sont en texte libre ; seule une donnée `BreadcrumbList` est publiée.
- Langue par défaut : le proxy et `x-default` renvoient vers le français les visiteurs d’une autre langue. Le positionnement international pourrait justifier l’anglais ; c’est une décision commerciale.
- Performance mobile de l’accueil : LCP de laboratoire de 2,6 à 2,7 s (objectif 2,5 s), dû à l’animation d’entrée validée du texte d’introduction. Réduire son délai ou ne pas animer ce paragraphe relève de la direction artistique ; à décider, puis à confirmer par les données de terrain après la mise en ligne.
- E-mails préparés sans déclencheur : l’invitation à un entretien, le refus de candidature et la confirmation de désabonnement sont seulement rendus. Décider s’ils doivent être envoyés, et par quelle action explicite. Un changement de statut ne doit jamais suffire.
- Newsletter : le numéro d’édition, la rubrique « À la une » et les cartes d’articles de la maquette exigeraient de nouveaux champs ou un lien avec les publications. Seul l’habillage des blocs existants est livré.
- Tests navigateur intermittents, sans modification du code concerné dans les lots 7.5 et 7.6.1 :
  - `applications.spec.ts` (« receives an offer application securely ») clique sur l’envoi avant l’hydratation du formulaire : la validation native du navigateur s’applique et les erreurs attendues n’apparaissent pas. La confirmation sans JavaScript peut aussi dépasser 10 secondes avec l’analyse antivirus.
  - Dans WebKit, l’espace de rédaction (lot 7.5) échoue parfois sous charge.

  Correction proposée, à autoriser : attendre l’attribut `novalidate` posé à l’hydratation avant de cliquer, et allonger le délai de la confirmation sans JavaScript.
- Recherche globale et notifications de la maquette : préciser leur fonctionnement (périmètre, sources, droits, rafraîchissement) avant tout développement. Elles ne sont pas affichées.
- Rubriques « Utilisateurs et permissions » et « Paramètres » de la maquette : aucun module correspondant n’existe ; elles ne sont pas affichées. Les badges de compteurs de la navigation ne sont pas développés : leur besoin reste à confirmer, les mêmes compteurs figurant dans « À traiter ».
- Libellé « Médiathèque » de la maquette : « Médias » est conservé, comme sur la page existante, jusqu’à décision.
- Tableau de bord :
  - le lien « Voir tout » des dernières activités de la maquette n’est pas affiché, faute de page d’historique complet ;
  - les éléments supprimés définitivement (demande, abonné, candidature) ne sont plus comptés dans les indicateurs ni dans le graphique ;
  - une publication republiée n’est comptée qu’à sa première publication ;
  - à confirmer : définition des indicateurs et choix des éléments « À traiter ».
- Valider avant l’ouverture publique du recrutement : base juridique, notice FR/EN et coordonnées d’exercice des droits, durées selon le devenir de la candidature, éventuelle CVthèque avec accord distinct, traitement des sauvegardes et accès des destinataires. La durée des candidatures non retenues est de 12 mois après clôture, sous réserve de justification juridique ; aucune CVthèque n’est activée. L’accusé de prise de connaissance ne constitue pas un consentement marketing.

### Avant mise en ligne

- Fournir le moyen de contact de secours auquel renvoie le message d’échec du formulaire.
- Lot 9 : les textes français fournis et leur traduction anglaise remplacent intégralement les pages provisoires. OVHcloud est renseigné comme hébergeur selon la source du responsable ; contact des droits : privacy@doelys.com. Valider localement le rendu et la traduction anglaise, sans assimiler cette validation à une conformité juridique.
- Arrêter hébergement, domaine/`SITE_URL`, HTTPS, secrets et sauvegarde/restauration de la base avec la clé de chiffrement administrateur. Le proxy doit ajouter l’adresse du visiteur à la fin de `X-Forwarded-For`.
- Compiler le frontend public avec `SITE_URL=https://www.doelys.com` et `SITE_INDEXING_ENABLED=true` ; toute autre instance reste non indexable. Après publication, suivre le [contrôle et le suivi](architecture.md#suivi-après-la-mise-en-ligne) dans Search Console et Bing Webmaster Tools.
- Avant toute activation Resend : vérifier `notifications.doelys.com` et `news.doelys.com`, créer deux clés d’envoi distinctes limitées à ces domaines, configurer le secret de signature côté API, et valider les budgets/cadences du compte partagé avec RESTOVAER (y compris les e-mails entrants). Le transport et ses événements sont implémentés avec des réponses simulées ; aucune configuration distante ni aucun envoi réel n’a été réalisé. Les expéditeurs et adresses de réponse restent configurables depuis le lot 7.6.1. La migration 0014 est appliquée localement après sauvegarde vérifiée ; les purges restent désactivées. Le contrôle réel des boîtes contact@ et recrutement@ et du rendu Gmail, Outlook, Apple Mail, Thunderbird, mobile et mode sombre reste à programmer séparément ; le lot 7.6.3 n’est pas commencé.
- La politique initiale des durées est validée et centralisée : voir [cycle de vie](architecture.md#cycle-de-vie-et-commandes-opérateur). Valider la finalité/base des candidatures non retenues, la liste d’opposition minimale, les catégories encore sans échéance et les dates historiques inconnues. Organiser gels, rotation des journaux externes, sauvegardes de 30 jours et réconciliation après restauration avant activation.
- Réserves juridiques maintenues au lot 9 : identité officielle de l’éditeur et du responsable du traitement ; constitution juridique de DOELYS ; bases juridiques par finalité ; formalités réglementaires dont IPDCP ; garanties des transferts internationaux et contrats des prestataires ; application effective des durées de conservation. Confirmer aussi établissements et publics visés pour l’article 3 du RGPD, procédure des droits et réclamations. Ne publier ni identité personnelle du fondateur ni renseignements d’immatriculation inventés. Les durées publiques restent prévues : aucune activation des purges ni vérification de leur exécution en production dans ce lot. Aucune conformité juridique n’est déduite de l’intégration ou des tests.
- Arrêter la configuration de production distincte : secrets forts, authentification PostgreSQL et droits séparés, HTTPS/HSTS, stockage et réseau du scanner, restrictions et ressources des conteneurs. Valider séparément une éventuelle CSP stricte (effet sur le rendu) et la politique des API navigateur inutilisées. Aucun changement structurel ou déploiement n’est compris dans le lot 7.3.

### Références initiales

Le cahier des charges Word présente encore l’anglais comme ultérieur et exclut des modules désormais demandés. La direction artistique et la V9 décrivent l’ancienne composition. La [feuille de route](#état-et-ordre-de-réalisation), les [contenus actuels](contenus.md) et les décisions approuvées prévalent sur ces points ; les documents d’origine ne sont pas réécrits silencieusement.

Les fichiers cités autrefois `DOELYS_charte_visuelle_direction_07_v1.md` et `DOELYS_tokens_direction_07.css` ne sont pas présents. L’identité V9 et les jetons existants servent de référence ; ne pas recréer des documents sans besoin réel.

Documents d’origine conservés : [cahier des charges](specifications/DOELYS_CDC_fonctionnel_V1.1.docx), [direction artistique](design/DOELYS_Direction_artistique_V1.docx) et [prototype V9](prototypes/DOELYS_vitrine_complete_V9_affinee.html). Les exigences actuelles et décisions approuvées dans les trois références Markdown prévalent lorsqu’elles les remplacent explicitement.
