import type { Content } from "./fr";

// Editorial sources and approval status: see docs/contenus.md.
export const en: Content = {
  locale: "en",
  signature: "Think higher. Build better.",
  otherLanguage: { label: "FR", name: "Français" },

  metadata: {
    title: "DOELYS — Data platform consulting and engineering",
    description:
      "We design and modernize the data platforms your business relies on to run its operations and make decisions.",
  },

  navigation: {
    skip: "Skip to main content",
    home: "DOELYS home",
    main: "Main navigation",
    mobile: "Mobile navigation",
    footer: "Footer navigation",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    backToTop: "Back to top",
    contact: "Contact",
    contactUs: "Contact us",
    newWindow: "(opens in a new window)",
    footerNavigation: "Navigation",
    footerProduct: "Product",
    about: "About us",
  },

  motion: {
    pause: "Stop animations",
    play: "Resume animations",
  },

  hero: {
    title: {
      before: "Technology is defined by the",
      accent: "change",
      after: "it creates.",
    },
    text: "We design and modernize the data platforms your business relies on to run its operations and make decisions.",
    discover: "Explore our expertise",
  },

  why: {
    title: "About DOELYS",
    paragraphs: [
      "DOELYS is a consulting and engineering firm specializing in data platforms.",
      "We help organizations design, develop, and modernize their data systems, while also building our own technology products.",
      "We believe that mastering data is a key driver of performance, innovation, and growth for businesses.",
    ],
  },

  capabilities: {
    title: "Our expertise",
    architecture: {
      title: "Data architecture",
      text: "Data architectures designed to meet your business requirements and support its long-term development.",
    },
    engineering: {
      title: "Data engineering",
      text: "Modern data platforms, products, and pipelines built to operate at the scale of your organization.",
    },
    modernization: {
      title: "Systems modernization",
      text: "Redesigning and migrating your existing data systems while maintaining performance and operational continuity.",
    },
    analytics: {
      title: "Analytics and decision-making",
      text: "Analytics solutions that help your business get full value from its data, improve operational management, and inform strategic decisions.",
    },
    intelligence: {
      title: "Artificial intelligence",
      text: "Artificial intelligence applications designed for your business environments and integrated into your production systems.",
    },
    governance: {
      title: "Data governance and quality",
      text: "Practices and tools to ensure the reliability, consistency, and effective management of data across your organization.",
    },
  },

  work: {
    title: "Our products",
    restovaer: {
      kind: "Restaurant sales analytics platform",
      text: "Restovaer is a platform developed by DOELYS that helps restaurant owners use their point-of-sale data to better understand sales, track performance, and run their business.",
      link: "Explore Restovaer",
      imageAlt:
        "Restovaer brand visual. Restovaer is a DOELYS product; this is not a software screenshot.",
      imageLabel: "DOELYS product",
      imageText: "Sales analytics platform",
    },
  },

  approach: {
    title: "Work with us",
    project: {
      title: "Entrust us with your project",
      text: "We take care of your project’s design, development, and delivery, taking responsibility for the entire engagement.",
    },
    expertise: {
      title: "Strengthen your teams",
      text: "We bring our technical expertise to support your teams and take on targeted assignments.",
    },
  },

  contact: {
    title: "Let’s talk about your project",
    text: "Let’s discuss your ambitions and bring your project to life.",
    close: "Close contact window",
    submit: "Submit request",
    pending: "Submitting…",
    success: "Your request has been received.",
    failure:
      "Your request could not be submitted. Please try again or use the contact information provided.",
    tooMany:
      "You have submitted several requests in a short time. Please try again later.",
    privacy: "Your data is used only to handle your request.",
    fields: {
      name: {
        label: "Your name",
        placeholder: "Your name",
        error: "Enter your name (2 to 120 characters).",
      },
      email: {
        label: "Your email address",
        placeholder: "you@company.com",
        error: "Enter a valid email address.",
      },
      message: {
        label: "Tell us briefly about your project",
        placeholder: "Briefly describe what you need...",
        error: "Describe your project in 10 to 3,000 characters.",
      },
    },
  },

  legal: {
    "notice": {
      "slug": "legal-notice",
      "title": "Legal notice",
      "introduction": [],
      "sections": [
        {
          "title": "About this website",
          "text": "The website https://www.doelys.com presents DOELYS, a consulting and engineering project specializing in data platforms.\n\nIts purpose is to present its areas of expertise, products, publications, and development plans.\n\nDOELYS is currently in the process of being established.\n\nFor any correspondence relating to the website: contact@doelys.com."
        },
        {
          "title": "Hosting",
          "text": "The website is hosted by OVHcloud.\n\nOVH SAS\n2, rue Kellermann\n59100 Roubaix — France\nRCS Lille Métropole: 424 761 419\nhttps://www.ovhcloud.com"
        },
        {
          "title": "Intellectual property",
          "text": "The texts, illustrations, photographs, graphic elements, logos, publications, and software components on this website are protected by applicable intellectual property provisions.\n\nAny reproduction, public display, modification, distribution, or use of these materials requires prior authorization from their respective rights holders, unless otherwise permitted by law or license.\n\nThird-party trademarks and content remain the property of their respective owners."
        },
        {
          "title": "Use of the website",
          "text": "The information presented on this website is provided for informational purposes and may be updated at any time.\n\nDOELYS endeavors to ensure the accuracy of the information published and the availability of the website.\n\nThe content presented does not, in itself, constitute a contractual commitment."
        },
        {
          "title": "External links",
          "text": "The website may contain links to third-party websites, products, or services. These have their own terms of use and privacy policies."
        },
        {
          "title": "Personal data protection",
          "text": "The arrangements for collecting, processing, and protecting personal data are described in our privacy policy.\n\nAny request relating to your personal data may be sent to privacy@doelys.com."
        },
        {
          "title": "Contact",
          "text": "For any question about the website or its content:\n\ncontact@doelys.com"
        }
      ]
    },
    "privacy": {
      "slug": "privacy-policy",
      "title": "Privacy policy",
      "contact": "privacy@doelys.com",
      "reference": "privacy policy",
      "introduction": [
        "DOELYS pays particular attention to respecting privacy and protecting personal data.",
        "This policy describes how personal data is collected, used, retained, and protected when you use our website."
      ],
      "sections": [
        {
          "title": "1. Scope",
          "text": "This policy covers the processing of personal data on the website https://www.doelys.com, including browsing, contact requests, newsletter subscriptions, and job applications."
        },
        {
          "title": "2. Data protection contact",
          "text": "If you have any questions about the processing of your personal data or wish to exercise your rights, you can contact us at:\n\nprivacy@doelys.com"
        },
        {
          "title": "3. Personal data collected",
          "text": "The data collected depends on the features you use and the information you choose to provide to us.",
          "subsections": [
            {
              "title": "Browsing",
              "text": "Certain technical information relating to your connection and your use of the website may be processed to ensure its operation, availability, and security."
            },
            {
              "title": "Contact requests",
              "text": "When you use our contact form, the information processed includes your name, email address, the nature of your request, and the content of your message.\n\nAdditional information relating to the handling and follow-up of your request may also be recorded."
            },
            {
              "title": "Newsletter",
              "text": "When you subscribe to our newsletter, the data processed includes your email address, language preference, and information relating to your consent and subscription."
            },
            {
              "title": "Recruitment",
              "text": "When you submit an application, the information processed may include your identity, contact details, résumé, professional background, motivation, and any additional information you choose to provide."
            }
          ]
        },
        {
          "title": "4. Purposes of processing",
          "text": "Personal data is used to:",
          "items": [
            "Respond to contact requests and follow up on them;",
            "Identify the needs expressed and prepare potential collaborations;",
            "Manage newsletter subscriptions and distribution;",
            "Review applications and follow up on recruitment;",
            "Administer, maintain, and secure the website;",
            "Prevent abuse and fraudulent use;",
            "Comply with applicable legal obligations."
          ],
          "after": [
            "Personal data is not sold to third parties."
          ]
        },
        {
          "title": "5. Legal bases for processing",
          "text": "Depending on its nature and purpose, processing may be based on your consent, pre-contractual steps taken at your request, legitimate interests relating to the operation and security of the website, or compliance with a legal obligation, subject to the conditions set out in the applicable regulations.\n\nNewsletter subscriptions are based on your agreement, confirmed by email. You may withdraw that agreement at any time."
        },
        {
          "title": "6. Data retention",
          "text": "Personal data is intended to be retained for as long as necessary to fulfill the purposes for which it is collected.\n\nOur retention policy provides for the following periods:",
          "table": {
            "headers": [
              "Data",
              "Planned retention period"
            ],
            "rows": [
              [
                "Closed contact requests",
                "12 months"
              ],
              [
                "Unconfirmed newsletter subscriptions",
                "30 days"
              ],
              [
                "Active subscriptions",
                "Until unsubscription"
              ],
              [
                "Unsuccessful applications",
                "12 months after closure, where retention is justified"
              ],
              [
                "Technical logs",
                "30 days"
              ],
              [
                "Administrative audit logs",
                "12 months"
              ],
              [
                "Expired administrative sessions",
                "7 days"
              ],
              [
                "Transactional email history",
                "90 days after processing ends"
              ]
            ]
          },
          "after": [
            "Requests and applications in progress are retained for as long as necessary to process them.",
            "Additional retention may be necessary to comply with a legal obligation, handle a complaint, or establish, exercise, or defend legal rights.",
            "After you unsubscribe, information strictly necessary to honor your objection may be retained to prevent further unsolicited messages."
          ]
        },
        {
          "title": "7. Data recipients",
          "text": "Access to personal data is limited to authorized individuals, according to their responsibilities and the needs of the processing concerned.\n\nData may also be processed by technical service providers necessary for the operation of the website.\n\nRésumés and documents submitted as part of recruitment are stored in a private area with restricted access."
        },
        {
          "title": "8. Service providers and international transfers",
          "text": "DOELYS uses, in particular, the following service providers:",
          "subsections": [
            {
              "title": "OVHcloud",
              "text": "Website hosting, storage of application data, and business email."
            },
            {
              "title": "Resend — Plus Five Five, Inc.",
              "text": "Delivery of transactional emails and newsletters.\n\nThe use of Resend involves, in particular, data processing and storage operations in the United States. Its data processing agreement provides for contractual mechanisms governing international transfers, including standard contractual clauses where applicable.\n\nFurther information about service providers and safeguards for international transfers may be requested at privacy@doelys.com."
            }
          ]
        },
        {
          "title": "9. Cookies and similar technologies",
          "text": "The website uses cookies and technical mechanisms necessary for its operation and security.\n\nIn particular, they enable authenticated sessions to be managed, administrative areas to be protected, and certain navigation preferences to be retained.\n\nThe website currently uses no advertising cookies or integrated audience measurement tools."
        },
        {
          "title": "10. Data security",
          "text": "Technical and organizational measures are implemented to protect personal data against unauthorized access, loss, alteration, and accidental disclosure.\n\nThese measures include encrypted communications, restricted access, enhanced authentication for administrative accounts, and protection of submitted documents.\n\nNo recruitment decision is made solely on the basis of automated processing."
        },
        {
          "title": "11. Your rights",
          "text": "Under the applicable regulations, you may have, in particular, the following rights:",
          "items": [
            "The right of access;",
            "The right to rectification;",
            "The right to erasure;",
            "The right to object;",
            "The right to restriction of processing;",
            "The right to data portability, where applicable;",
            "The right to withdraw your consent."
          ],
          "after": [
            "To exercise your rights, you may send your request to privacy@doelys.com.",
            "You may also lodge a complaint with the competent personal data protection authority."
          ]
        },
        {
          "title": "12. Changes to this policy",
          "text": "This policy may be updated to reflect changes to the website, the services offered, processing practices, and applicable regulations.\n\nThe updated version is available on this page."
        },
        {
          "title": "13. Contact",
          "text": "For any question relating to the protection of your personal data:\n\nprivacy@doelys.com"
        }
      ]
    }
  },

  notFound: {
    title: "Page not found",
    text: "This page does not exist or has moved.",
    link: "Back to home",
  },
};
