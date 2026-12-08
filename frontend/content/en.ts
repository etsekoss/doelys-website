import type { Content } from "./fr";

// Editorial sources and approval status: see docs/contenus.md.
export const en: Content = {
  locale: "en",
  signature: "Think higher. Build better.",
  otherLanguage: { label: "FR", name: "Français" },

  metadata: {
    title: "DOELYS — Think higher. Build better.",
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
