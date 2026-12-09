import type { Locale } from "@/lib/locales";

export type LegalSection = {
  title: string; text: string;
  subsections?: { title: string; text: string }[];
  items?: string[];
  table?: { headers: string[]; rows: string[][] };
  after?: string[];
};
type LegalDocument = { slug: string; title: string; introduction: string[]; sections: LegalSection[] };
export type LegalContent = {
  notice: LegalDocument;
  privacy: LegalDocument & { contact: string; reference: string };
};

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
    "notice": {
      "introduction": [],
      "sections": [
        {
          "title": "Présentation du site",
          "text": "Le site https://www.doelys.com présente DOELYS, un projet de conseil et d’ingénierie spécialisé dans les plateformes de données.\n\nIl a pour vocation de présenter ses expertises, ses produits, ses publications et ses perspectives de développement.\n\nDOELYS est actuellement en phase de constitution.\n\nPour toute correspondance relative au site : contact@doelys.com."
        },
        {
          "title": "Hébergement",
          "text": "Le site est hébergé par OVHcloud.\n\nOVH SAS\n2, rue Kellermann\n59100 Roubaix — France\nRCS Lille Métropole : 424 761 419\nhttps://www.ovhcloud.com"
        },
        {
          "title": "Propriété intellectuelle",
          "text": "Les textes, illustrations, photographies, éléments graphiques, logos, publications et composants logiciels présents sur ce site sont protégés par les dispositions applicables en matière de propriété intellectuelle.\n\nToute reproduction, représentation, modification, diffusion ou exploitation de ces éléments est soumise à l’autorisation préalable de leurs titulaires, sauf disposition légale ou licence contraire.\n\nLes marques et contenus appartenant à des tiers demeurent la propriété de leurs titulaires respectifs."
        },
        {
          "title": "Utilisation du site",
          "text": "Les informations présentées sur ce site ont une vocation informative et peuvent être actualisées à tout moment.\n\nDOELYS s’efforce d’assurer l’exactitude des informations publiées ainsi que la disponibilité du site.\n\nLes contenus présentés ne constituent pas, à eux seuls, un engagement contractuel."
        },
        {
          "title": "Liens externes",
          "text": "Le site peut contenir des liens vers des sites, produits ou services tiers. Ces derniers disposent de leurs propres conditions d’utilisation et politiques de confidentialité."
        },
        {
          "title": "Protection des données personnelles",
          "text": "Les modalités de collecte, de traitement et de protection des données personnelles sont décrites dans notre politique de confidentialité.\n\nToute demande relative à vos données personnelles peut être adressée à privacy@doelys.com."
        },
        {
          "title": "Contact",
          "text": "Pour toute question concernant le site ou ses contenus :\n\ncontact@doelys.com"
        }
      ],
      "slug": "mentions-legales",
      "title": "Mentions légales"
    },
    "privacy": {
      "introduction": [
        "DOELYS accorde une attention particulière au respect de la vie privée et à la protection des données personnelles.",
        "La présente politique décrit les modalités de collecte, d’utilisation, de conservation et de protection des données personnelles dans le cadre de l’utilisation de notre site internet."
      ],
      "sections": [
        {
          "title": "1. Champ d’application",
          "text": "Cette politique concerne les traitements de données personnelles réalisés sur le site https://www.doelys.com, notamment dans le cadre de la navigation, des demandes de contact, des inscriptions à la newsletter et des candidatures."
        },
        {
          "title": "2. Contact relatif à la protection des données",
          "text": "Pour toute question concernant le traitement de vos données personnelles ou pour exercer vos droits, vous pouvez nous contacter à l’adresse suivante :\n\nprivacy@doelys.com"
        },
        {
          "title": "3. Données personnelles collectées",
          "text": "Les données collectées dépendent des fonctionnalités que vous utilisez et des informations que vous choisissez de nous communiquer.",
          "subsections": [
            {
              "title": "Navigation",
              "text": "Certaines informations techniques relatives à votre connexion et à votre utilisation du site peuvent être traitées afin d’assurer son fonctionnement, sa disponibilité et sa sécurité."
            },
            {
              "title": "Demandes de contact",
              "text": "Lorsque vous utilisez notre formulaire de contact, les informations traitées comprennent votre nom, votre adresse électronique, la nature de votre demande et le contenu de votre message.\n\nDes informations complémentaires relatives au traitement et au suivi de votre demande peuvent également être enregistrées."
            },
            {
              "title": "Newsletter",
              "text": "Dans le cadre d’une inscription à notre newsletter, les données traitées comprennent votre adresse électronique, votre préférence linguistique et les informations relatives à votre consentement et à votre abonnement."
            },
            {
              "title": "Recrutement",
              "text": "Lorsque vous transmettez une candidature, les informations traitées peuvent comprendre votre identité, vos coordonnées, votre curriculum vitæ, votre parcours professionnel, votre motivation et les renseignements complémentaires que vous choisissez de communiquer."
            }
          ]
        },
        {
          "title": "4. Finalités des traitements",
          "text": "Les données personnelles sont utilisées pour :",
          "items": [
            "Répondre aux demandes de contact et assurer leur suivi ;",
            "Identifier les besoins exprimés et préparer d’éventuelles collaborations ;",
            "Gérer les abonnements et la diffusion de la newsletter ;",
            "Examiner les candidatures et assurer le suivi du recrutement ;",
            "Administrer, maintenir et sécuriser le site ;",
            "Prévenir les abus et les utilisations frauduleuses ;",
            "Répondre aux obligations légales applicables."
          ],
          "after": [
            "Les données personnelles ne sont pas commercialisées auprès de tiers."
          ]
        },
        {
          "title": "5. Fondements des traitements",
          "text": "Selon leur nature et leur finalité, les traitements peuvent reposer sur votre consentement, les démarches précontractuelles effectuées à votre demande, les intérêts légitimes liés au fonctionnement et à la sécurité du site ou le respect d’une obligation légale, dans les conditions prévues par la réglementation applicable.\n\nL’inscription à la newsletter repose sur votre accord, confirmé par courrier électronique. Vous pouvez retirer cet accord à tout moment."
        },
        {
          "title": "6. Conservation des données",
          "text": "Les données personnelles ont vocation à être conservées pendant la durée nécessaire à la réalisation des finalités pour lesquelles elles sont collectées.\n\nNotre politique de conservation prévoit les durées suivantes :",
          "table": {
            "headers": [
              "Données",
              "Durée de conservation prévue"
            ],
            "rows": [
              [
                "Demandes de contact clôturées",
                "12 mois"
              ],
              [
                "Inscriptions non confirmées à la newsletter",
                "30 jours"
              ],
              [
                "Abonnements actifs",
                "Jusqu’au désabonnement"
              ],
              [
                "Candidatures non retenues",
                "12 mois après clôture, lorsqu’une conservation est justifiée"
              ],
              [
                "Journaux techniques",
                "30 jours"
              ],
              [
                "Journaux d’audit administratif",
                "12 mois"
              ],
              [
                "Sessions administratives expirées",
                "7 jours"
              ],
              [
                "Historique des courriers électroniques transactionnels",
                "90 jours après la fin du traitement"
              ]
            ]
          },
          "after": [
            "Les demandes et candidatures en cours sont conservées pendant la durée nécessaire à leur traitement.",
            "Une conservation supplémentaire peut être nécessaire pour respecter une obligation légale, traiter une réclamation ou assurer la défense de droits.",
            "Après un désabonnement, les informations strictement nécessaires au respect de votre opposition peuvent être conservées afin d’éviter tout nouvel envoi non sollicité."
          ]
        },
        {
          "title": "7. Destinataires des données",
          "text": "L’accès aux données personnelles est limité aux personnes habilitées, selon leurs responsabilités et les besoins liés au traitement concerné.\n\nLes données peuvent également être traitées par les prestataires techniques nécessaires au fonctionnement du site.\n\nLes curriculum vitæ et les documents transmis dans le cadre du recrutement sont conservés dans un espace privé dont l’accès est restreint."
        },
        {
          "title": "8. Prestataires et transferts internationaux",
          "text": "DOELYS utilise notamment les services des prestataires suivants :",
          "subsections": [
            {
              "title": "OVHcloud",
              "text": "Hébergement du site, stockage des données applicatives et messagerie professionnelle."
            },
            {
              "title": "Resend — Plus Five Five, Inc.",
              "text": "Transmission des courriers électroniques transactionnels et des newsletters.\n\nL’utilisation de Resend implique notamment des opérations de traitement et de stockage de données aux États-Unis. Son accord de traitement des données prévoit des mécanismes contractuels encadrant les transferts internationaux, notamment des clauses contractuelles types lorsque celles-ci sont applicables.\n\nDes informations complémentaires concernant les prestataires et les garanties relatives aux transferts internationaux peuvent être demandées à privacy@doelys.com."
            }
          ]
        },
        {
          "title": "9. Cookies et technologies similaires",
          "text": "Le site utilise des cookies et mécanismes techniques nécessaires à son fonctionnement et à sa sécurité.\n\nIls permettent notamment de gérer les sessions authentifiées, de protéger les espaces administratifs et de conserver certaines préférences de navigation.\n\nLe site n’utilise actuellement aucun cookie publicitaire ni dispositif intégré de mesure d’audience."
        },
        {
          "title": "10. Sécurité des données",
          "text": "Des mesures techniques et organisationnelles sont mises en œuvre afin de protéger les données personnelles contre les accès non autorisés, la perte, l’altération et la divulgation accidentelle.\n\nCes mesures comprennent notamment le chiffrement des communications, la restriction des accès, l’authentification renforcée des comptes administratifs et la protection des documents transmis.\n\nAucune décision de recrutement n’est prise exclusivement sur la base d’un traitement automatisé."
        },
        {
          "title": "11. Vos droits",
          "text": "Conformément à la réglementation applicable, vous pouvez notamment disposer des droits suivants :",
          "items": [
            "Droit d’accès ;",
            "Droit de rectification ;",
            "Droit à l’effacement ;",
            "Droit d’opposition ;",
            "Droit à la limitation du traitement ;",
            "Droit à la portabilité des données, lorsqu’il est applicable ;",
            "Droit de retirer votre consentement."
          ],
          "after": [
            "Pour exercer vos droits, vous pouvez adresser votre demande à privacy@doelys.com.",
            "Vous pouvez également introduire une réclamation auprès de l’autorité compétente en matière de protection des données personnelles."
          ]
        },
        {
          "title": "12. Modification de la politique",
          "text": "La présente politique peut être actualisée afin de tenir compte des évolutions du site, des services proposés, des pratiques de traitement et de la réglementation applicable.\n\nLa version actualisée est disponible sur cette page."
        },
        {
          "title": "13. Contact",
          "text": "Pour toute question relative à la protection de vos données personnelles :\n\nprivacy@doelys.com"
        }
      ],
      "slug": "confidentialite",
      "title": "Politique de confidentialité",
      "contact": "privacy@doelys.com",
      "reference": "politique de confidentialité"
    }
  } as LegalContent,

  notFound: {
    title: "Page introuvable",
    text: "Cette page n’existe pas ou a été déplacée.",
    link: "Retour à l’accueil",
  },
};

export type Content = typeof fr;
