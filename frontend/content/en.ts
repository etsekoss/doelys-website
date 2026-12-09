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
      contact: "privacy@doelys.com",
      slug: "privacy-policy",
      title: "Privacy policy",
      sections: [
        {"title":"Working draft — approval required before publication","text":"This policy describes processing on the DOELYS website and the initial retention policy. The controller’s full legal identity, detailed legal bases, providers and processing locations still require approval before publication. No claim of legal compliance is made."},
        {"title":"Data controller","text":"DOELYS determines the purposes and means of the processing described here. For questions or requests concerning your data: privacy@doelys.com. The full legal name, registered address and other identification details remain to be confirmed."},
        {"title":"Contact requests","text":"We collect your name, email address, message, request type and language, date and status. A derived network fingerprint protects the form against abuse; the raw IP address is not stored in the contact record. This information is used to reply and, at your request, prepare a possible contractual relationship. Pre-contractual steps at your request are the proposed basis for exchanges preparing a contract; the basis for other enquiries requires approval. Closed requests are erased 12 calendar months after their latest closure. Open requests remain necessary for their handling."},
        {"title":"Newsletter and unsubscribing","text":"We process your email address, language, consent request and confirmation, dates and subscription status, and technical anti-abuse fingerprints. Subscription requires your agreement and email confirmation; the confirmation link expires after 48 hours and works once. Unconfirmed records are erased 30 days after the latest subscription request. Active subscriptions are kept until you unsubscribe, using the link in each newsletter. No open tracking is implemented. Following unsubscription or exclusion, the profile and associated emails are erased at the next cleanup; only the address, exclusion or objection reason and date are kept to prevent unwanted mail. Subscribing again after unsubscribing requires fresh agreement and confirmation. The justification and retention of the do-not-send list still require approval."},
        {"title":"Recruitment and CVs","text":"Without creating an account, you provide first name, last name, email, a PDF CV and acknowledgement of the notice; phone, cover letter, professional links and desired role are optional according to the application route. The offer, language, dates, status, internal notes and history support recruitment follow-up. CVs are scanned locally for security, stored privately and accessible only to authorized administrators and recruiters. No automated profile analysis or automated recruitment decision is implemented. Pre-contractual steps at your request are the proposed basis for reviewing your application; this qualification requires approval. For unsuccessful applications, the selected period is 12 calendar months after the latest closure, subject to a justified purpose and legal basis. Automatic erasure remains blocked until this justification is approved. No talent pool is created by default. Active files and the handling of successful applications require separate follow-up."},
        {"title":"Administration, security and technical cookies","text":"Administrative accounts use a username, role, hashed password, encrypted factor, recovery codes and sessions. Audit events record the actor, action, resource and date without copying messages or notes. Expired or revoked sessions are erased 7 days after access actually ends, including through inactivity; audit events are erased 12 calendar months after the event. Technical access logs are retained for 30 days after the UTC daily segment closes. They may include connection information, without search parameters. Session and CSRF cookies secure administration; an administrative navigation preference may be kept for one year. No advertising cookie or audience measurement tool is integrated. Legal bases for security processing remain to be specified."},
        {"title":"Emails, cleanup and backups","text":"Completed transactional email history is erased 90 days after sending or processing ends; messages still pending are not removed under this deadline. Local simulated-email captures are retained for 24 hours after writing. Anti-abuse counters are cleaned according to their technical window, generally 24 hours; contact fingerprints follow the contact record. Cleanup is periodic and may be suspended for a documented preservation obligation or dispute. Unknown historical dates are not invented. Destructive cleanup is disabled in development. The backup policy provides for 30 days after creation; production implementation and handling copies after restoration remain to be established."},
        {"title":"Recipients, processors and transfers","text":"Contacts are restricted to administrators, newsletters to administrators and authorized communications personnel, and applications to administrators and recruiters. Authorized operators provide operations and security support. CVs are never attached to internal notifications. In the local environment, emails are simulated only; real sending through Resend is not enabled. Future hosting, email and backup providers, their processing countries, safeguards and any transfers must be identified and approved before production. No data location is assumed."},
        {"title":"Your rights and contact","text":"You may request information about processing, access, correction, objection or erasure under applicable law at privacy@doelys.com. Identity checks will be limited to what is necessary. Erasure may be deferred where a documented preservation obligation or dispute justifies it. Where processing relies on consent, you may withdraw it for the future; newsletter messages retain an unsubscribe option. If the GDPR applies, additional rights, including restriction and portability where provided for, will also be considered. You may contact Togo’s Instance de protection des données à caractère personnel (IPDCP) and, where applicable, the competent GDPR supervisory authority."},
        {"title":"Applicable framework and outstanding confirmations","text":"Togolese Law No. 2019-014 of 29 October 2019 is the framework examined, including information, legitimacy of processing, retention and individual rights. IPDCP formalities and transfer conditions must be checked against the selected processing activities and providers. GDPR applicability must be assessed against DOELYS establishments and activities targeting individuals in the European Union or monitoring their behaviour. Mere accessibility of the website from the European Union does not establish applicability. This analysis and the French and English wording remain subject to approval before publication."},
      ],
    },
  },

  notFound: {
    title: "Page not found",
    text: "This page does not exist or has moved.",
    link: "Back to home",
  },
};
