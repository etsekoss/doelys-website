import type { Content } from "./fr";

// Approved texts: see docs/content before changing a word.
export const en: Content = {
  locale: "en",
  signature: "Think higher. Build better.",
  otherLanguage: { label: "FR", name: "Français" },

  metadata: {
    title: "DOELYS — Think higher. Build better.",
    description:
      "We design and modernize the data platforms businesses rely on to run their operations and make decisions.",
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
    text: "We design and modernize the data platforms businesses rely on to run their operations and make decisions.",
  },

  why: {
    title: "Why DOELYS?",
    text: "We approach every project with a vision that extends beyond deployment. Our standards are built on sound technical decisions, rigorous execution, and a commitment to reliable, lasting systems that evolve with the needs of the business.",
  },

  capabilities: {
    title: "What we build",
    architecture: {
      title: "Data architecture",
      text: "Data architectures designed to meet enterprise requirements and support organizations as they evolve over time.",
    },
    engineering: {
      title: "Data engineering",
      text: "Modern data platforms, products, and pipelines built for enterprise scale.",
    },
    modernization: {
      title: "Modernization",
      text: "Redesigning and migrating existing data systems while maintaining performance and operational continuity.",
    },
    analytics: {
      title: "Analytics",
      text: "Analytics solutions that help businesses get full value from their data, from day-to-day operations to strategic decisions.",
    },
    intelligence: {
      title: "Artificial intelligence",
      text: "AI applications designed for business environments, from development to production deployment.",
    },
    operations: {
      title: "Operations",
      text: "Monitoring, automation, and ongoing maintenance of data platforms.",
    },
  },

  work: {
    title: "Our work",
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
    title: "Our approach",
    project: {
      title: "A project to deliver",
      text: "From defining requirements to final delivery, we manage and execute your projects, taking responsibility for the entire engagement.",
    },
    expertise: {
      title: "Expertise to strengthen your team",
      text: "We bring in the right skills to support your teams and take on targeted technical assignments.",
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
    pending: "To be completed before launch.",
    notice: {
      slug: "legal-notice",
      title: "Legal notice",
      sections: [
        { title: "Site publisher", text: "" },
        { title: "Publication manager", text: "" },
        { title: "Hosting", text: "" },
      ],
    },
    privacy: {
      slug: "privacy-policy",
      title: "Privacy policy",
      sections: [
        {
          title: "Data we collect",
          text: "When you contact us, we store your name, email address, message, site language, and the date of your request. We also keep a code derived from your IP address, without storing the address itself.",
        },
        {
          title: "How we use it",
          text: "We use this data only to handle your request and protect the form from abuse. It is never used for advertising.",
        },
        {
          title: "Recipients",
          text: "Your request is sent to DOELYS by email. Resend delivers these messages.",
        },
        { title: "Retention period", text: "" },
        { title: "Your rights", text: "" },
        {
          title: "Cookies",
          text: "This site uses no cookies and no audience measurement.",
        },
      ],
    },
  },

  notFound: {
    title: "Page not found",
    text: "This page does not exist or has moved.",
    link: "Back to home",
  },
};
