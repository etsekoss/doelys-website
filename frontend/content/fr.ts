import type { Locale } from "@/lib/locales";

// Editorial sources and approval status: see docs/contenus.md.
export const fr = {
  locale: "fr" as Locale,
  signature: "Think higher. Build better.",
  otherLanguage: { label: "EN", name: "English" },

  metadata: {
    title: "DOELYS — Conseil et ingénierie des plateformes de données",
    description:
      "Nous concevons et modernisons les plateformes de données sur lesquelles votre entreprise s’appuie pour piloter ses activités et prendre ses décisions.",
  },

  navigation: {
    skip: "Aller au contenu",
    home: "DOELYS, retour à l’accueil",
    main: "Navigation principale",
    mobile: "Navigation mobile",
    footer: "Navigation de pied de page",
    openMenu: "Ouvrir le menu",
    closeMenu: "Fermer le menu",
    backToTop: "Retour en haut de page",
    contact: "Contact",
    contactUs: "Nous contacter",
    newWindow: "(nouvelle fenêtre)",
    footerNavigation: "Navigation",
    footerProduct: "Produit",
    about: "À propos",
  },

  motion: {
    pause: "Arrêter les animations",
    play: "Reprendre les animations",
  },

  hero: {
    title: {
      before: "La technologie ne vaut que par ce qu’elle",
      accent: "change.",
      after: "",
    },
    text: "Nous concevons et modernisons les plateformes de données sur lesquelles votre entreprise s’appuie pour piloter ses activités et prendre ses décisions.",
    discover: "Découvrir nos expertises",
  },

  why: {
    title: "À propos de DOELYS",
    paragraphs: [
      "DOELYS est une entreprise de conseil et d’ingénierie spécialisée dans les plateformes de données.",
      "Nous accompagnons les organisations dans la conception, le développement et la modernisation de leurs systèmes de données, tout en développant nos propres produits technologiques.",
      "Notre conviction est que la maîtrise des données constitue un levier essentiel de performance, d’innovation et de développement pour les entreprises.",
    ],
  },

  capabilities: {
    title: "Nos expertises",
    architecture: {
      title: "Architecture data",
      text: "Des architectures de données conçues pour répondre aux exigences de votre entreprise et accompagner durablement son évolution.",
    },
    engineering: {
      title: "Ingénierie des données",
      text: "Des plateformes, des produits et des pipelines de données modernes, développés pour fonctionner à l’échelle de votre organisation.",
    },
    modernization: {
      title: "Modernisation des systèmes",
      text: "La refonte et la migration de vos systèmes de données existants, avec une maîtrise des performances et de la continuité des opérations.",
    },
    analytics: {
      title: "Analytique et décision",
      text: "Des solutions d’analyse qui permettent à votre entreprise d’exploiter pleinement ses données, d’améliorer son pilotage opérationnel et d’éclairer ses décisions stratégiques.",
    },
    intelligence: {
      title: "Intelligence artificielle",
      text: "Des applications d’intelligence artificielle conçues pour vos environnements professionnels et intégrées à vos systèmes de production.",
    },
    governance: {
      title: "Gouvernance et qualité des données",
      text: "Des pratiques et des outils pour garantir la fiabilité, la cohérence et la maîtrise de vos données au sein de votre organisation.",
    },
  },

  work: {
    title: "Nos produits",
    restovaer: {
      kind: "Plateforme d’analyse commerciale pour la restauration",
      text: "Restovaer est une plateforme développée par DOELYS qui permet aux restaurateurs d’exploiter leurs données de caisse pour mieux comprendre leurs ventes, suivre leurs performances et piloter leur activité.",
      link: "Découvrir Restovaer",
      imageAlt:
        "Visuel de marque Restovaer, produit développé par DOELYS ; ce visuel ne représente pas une capture du logiciel.",
      imageLabel: "Produit DOELYS",
      imageText: "Plateforme d’analyse commerciale",
    },
  },

  approach: {
    title: "Travailler avec nous",
    project: {
      title: "Confiez-nous votre projet",
      text: "Nous prenons en charge la conception, le développement et la réalisation de votre projet, avec une responsabilité sur l’ensemble de la mission.",
    },
    expertise: {
      title: "Renforcez vos équipes",
      text: "Nous mobilisons notre expertise technique pour accompagner vos équipes et intervenir sur des missions ciblées.",
    },
  },

  contact: {
    title: "Parlons de votre projet",
    text: "Échangeons sur vos ambitions et donnons forme à votre projet.",
    close: "Fermer la fenêtre de contact",
    submit: "Envoyer ma demande",
    pending: "Envoi en cours…",
    success: "Votre demande a bien été reçue.",
    failure:
      "Votre demande n’a pas pu être envoyée. Réessayez ou utilisez le moyen de contact indiqué.",
    tooMany:
      "Vous avez envoyé plusieurs demandes en peu de temps. Réessayez plus tard.",
    privacy: "Vos données servent uniquement à traiter votre demande.",
    fields: {
      name: {
        label: "Votre nom",
        placeholder: "Votre nom",
        error: "Indiquez votre nom (2 à 120 caractères).",
      },
      email: {
        label: "Votre adresse e-mail",
        placeholder: "vous@entreprise.com",
        error: "Indiquez une adresse e-mail valide.",
      },
      message: {
        label: "En quelques mots, votre projet",
        placeholder: "Présentez brièvement votre besoin...",
        error: "Décrivez votre projet en 10 à 3 000 caractères.",
      },
    },
  },

  legal: {
    pending: "À compléter avant la mise en ligne.",
    notice: {
      slug: "mentions-legales",
      title: "Mentions légales",
      sections: [
        { title: "Éditeur du site", text: "" },
        { title: "Responsable de la publication", text: "" },
        { title: "Hébergement", text: "" },
      ],
    },
    privacy: {
      contact: "privacy@doelys.com",
      slug: "confidentialite",
      title: "Politique de confidentialité",
      sections: [
        {
          title: "Version de travail à valider avant publication",
          text: "Cette politique décrit les traitements du site DOELYS et la politique initiale de conservation. L’identité juridique complète du responsable, les bases juridiques détaillées, les prestataires et les lieux de traitement doivent encore être validés avant publication. Aucune conformité juridique n’est affirmée.",
        },
        {
          title: "Responsable du traitement",
          text: "DOELYS détermine les finalités et les moyens des traitements présentés ici. Pour toute question ou demande relative à vos données : privacy@doelys.com. La dénomination juridique complète, l’adresse sociale et les autres informations d’identification restent à confirmer.",
        },
        {
          title: "Demandes de contact",
          text: "Nous collectons votre nom, votre adresse e-mail, votre message, le type et la langue de votre demande, sa date et son statut. Une empreinte réseau calculée protège le formulaire contre les abus, sans conservation de l’adresse IP brute dans le dossier. Ces données servent à vous répondre et à préparer, à votre demande, une éventuelle relation contractuelle. Les mesures précontractuelles prises à votre demande constituent la base envisagée pour les échanges préparant un contrat ; la base des autres demandes doit être validée. Les demandes clôturées sont effacées après 12 mois calendaires depuis leur dernière clôture. Les demandes encore actives restent nécessaires à leur traitement.",
        },
        {
          title: "Newsletter et désabonnement",
          text: "Nous traitons votre adresse e-mail, votre langue, votre demande de consentement et sa confirmation, les dates et l’état de l’abonnement ainsi que des empreintes techniques anti-abus. L’inscription repose sur votre accord et une confirmation par e-mail ; le lien de confirmation est valable 48 heures et ne fonctionne qu’une fois. Sans confirmation, le dossier est effacé après 30 jours depuis la dernière demande d’inscription. Un abonnement actif est conservé jusqu’au désabonnement, possible depuis chaque newsletter. Aucun suivi d’ouverture n’est mis en place. Après désabonnement ou exclusion, le profil et les e-mails associés sont effacés au prochain nettoyage ; seuls l’adresse, le motif d’opposition ou d’exclusion et sa date sont conservés pour empêcher les envois indésirables. Une nouvelle inscription après désabonnement exige un nouvel accord et une nouvelle confirmation. La justification et la durée de la liste d’opposition restent à valider.",
        },
        {
          title: "Recrutement et CV",
          text: "Sans création de compte, vous fournissez prénom, nom, e-mail, CV PDF et prise de connaissance de la notice ; téléphone, motivation, liens professionnels et poste recherché sont facultatifs selon le parcours. L’offre, la langue, les dates, le statut, les notes internes et l’historique servent au suivi du recrutement. Le CV est analysé localement pour la sécurité, stocké dans un espace privé et accessible uniquement aux administrateurs et recruteurs autorisés. Aucune analyse automatique du profil ni décision de recrutement automatisée n’est mise en œuvre. Les mesures précontractuelles prises à votre demande constituent la base envisagée pour l’examen de votre candidature ; cette qualification reste à valider. Pour les candidatures non retenues, la durée retenue est de 12 mois calendaires après la dernière clôture, sous réserve d’une finalité et d’une base juridique justifiées. Leur purge automatique reste bloquée tant que cette justification n’est pas validée. Aucun vivier de candidats n’est constitué par défaut. Les dossiers actifs et le devenir des candidatures retenues nécessitent un suivi distinct.",
        },
        {
          title: "Administration, sécurité et cookies techniques",
          text: "Les comptes administratifs utilisent un identifiant, un rôle, un mot de passe haché, un facteur chiffré, des codes de récupération et des sessions. Les événements d’audit enregistrent l’acteur, l’action, la ressource et la date, sans copie des messages ni des notes. Les sessions expirées ou révoquées sont effacées après 7 jours depuis la fin effective de l’accès, y compris par inactivité ; les événements d’audit après 12 mois calendaires depuis l’événement. Les journaux d’accès techniques sont conservés 30 jours depuis la fin du segment journalier UTC. Ils peuvent inclure des informations de connexion, sans paramètres de recherche. Les cookies de session et de protection CSRF sécurisent l’administration ; une préférence de navigation administrative peut être conservée un an. Aucun cookie publicitaire ni outil de mesure d’audience n’est intégré. Les bases juridiques des traitements de sécurité restent à préciser.",
        },
        {
          title: "E-mails, nettoyage et sauvegardes",
          text: "L’historique des e-mails transactionnels terminés est effacé après 90 jours depuis l’envoi ou la fin du traitement ; les messages encore en attente ne sont pas supprimés au titre de cette échéance. Les captures locales d’e-mails simulés sont conservées 24 heures depuis leur écriture. Les compteurs anti-abus sont nettoyés selon leur fenêtre technique, généralement 24 heures ; les empreintes des contacts suivent le dossier. Les purges sont périodiques et peuvent être suspendues pour une obligation de conservation ou un litige documenté. Les dates historiques inconnues ne sont pas inventées. En développement, les purges sont désactivées. La politique de sauvegarde prévoit 30 jours depuis la création ; sa mise en œuvre de production et le traitement des copies après restauration restent à mettre en place.",
        },
        {
          title: "Destinataires, sous-traitants et transferts",
          text: "Les contacts sont réservés aux administrateurs, la newsletter aux administrateurs et personnes autorisées à la communication, les candidatures aux administrateurs et recruteurs. Les opérateurs habilités interviennent pour l’exploitation et la sécurité. Les CV ne sont jamais joints aux notifications internes. Dans l’environnement local, les e-mails sont uniquement simulés ; aucun envoi réel via Resend n’est activé. Les futurs prestataires d’hébergement, de messagerie et de sauvegarde, leurs pays de traitement, leurs garanties et les éventuels transferts doivent être identifiés et validés avant mise en production. Aucune localisation des données n’est présumée.",
        },
        {
          title: "Vos droits et votre contact",
          text: "Vous pouvez demander des informations sur les traitements, l’accès à vos données, leur rectification, votre opposition ou leur effacement dans les conditions prévues par le droit applicable, à privacy@doelys.com. La vérification de votre identité sera limitée au nécessaire. L’effacement peut être différé lorsqu’une obligation de conservation ou un litige documenté le justifie. Lorsque le traitement repose sur votre consentement, vous pouvez le retirer pour l’avenir ; le désabonnement newsletter reste accessible dans les messages. Si le RGPD s’applique, les droits supplémentaires, notamment limitation et portabilité lorsqu’elles sont prévues, seront également pris en compte. Vous pouvez saisir l’Instance de protection des données à caractère personnel (IPDCP) au Togo et, si applicable, l’autorité compétente au titre du RGPD.",
        },
        {
          title: "Cadre applicable et points à confirmer",
          text: "La loi togolaise n° 2019-014 du 29 octobre 2019 constitue le cadre examiné, notamment pour l’information, la légitimité des traitements, la conservation et les droits des personnes. Les formalités auprès de l’IPDCP et les conditions de transferts doivent être vérifiées selon les traitements et prestataires retenus. L’applicabilité du RGPD doit être appréciée selon l’établissement de DOELYS et les activités visant des personnes dans l’Union européenne ou suivant leur comportement. La seule accessibilité du site depuis l’Union européenne ne suffit pas à la conclure. Cette analyse et les formulations françaises et anglaises restent soumises à validation avant publication.",
        },
      ],
    },
  },

  notFound: {
    title: "Page introuvable",
    text: "Cette page n’existe pas ou a été déplacée.",
    link: "Retour à l’accueil",
  },
};

export type Content = typeof fr;
