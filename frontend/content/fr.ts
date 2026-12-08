import type { Locale } from "@/lib/locales";

// Editorial sources and approval status: see docs/contenus.md.
export const fr = {
  locale: "fr" as Locale,
  signature: "Think higher. Build better.",
  otherLanguage: { label: "EN", name: "English" },

  metadata: {
    title: "DOELYS — Think higher. Build better.",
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
      slug: "confidentialite",
      title: "Politique de confidentialité",
      sections: [
        {
          title: "Données collectées",
          text: "Lorsque vous nous contactez, nous enregistrons votre nom, votre adresse e-mail, votre message, la langue du site et la date de votre demande. Nous conservons aussi un code calculé à partir de votre adresse IP, sans enregistrer l’adresse elle-même.",
        },
        {
          title: "Utilisation",
          text: "Ces données servent uniquement à traiter votre demande et à protéger le formulaire contre les abus. Elles ne sont utilisées à aucune fin publicitaire.",
        },
        {
          title: "Destinataires",
          text: "Votre demande est transmise à DOELYS par e-mail. Le service Resend assure l’envoi de ces messages.",
        },
        { title: "Durée de conservation", text: "" },
        { title: "Vos droits", text: "" },
        {
          title: "Cookies",
          text: "Ce site n’utilise ni cookie ni outil de mesure d’audience.",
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
