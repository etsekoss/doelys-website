import type { Locale } from "./locales";
import { siteName, siteUrl } from "./site";
import { configuredSocialLinks } from "./social-links";

/**
 * Schema.org data for search engines. Every value repeats a fact visible on the page: no logo,
 * address or rating is declared until one is approved and shown on the site.
 */
type StructuredData = Record<string, unknown>;

export const organizationId = `${siteUrl}/#organization`;
export const websiteId = `${siteUrl}/#website`;
export const languageTags: Record<Locale, string> = { fr: "fr-FR", en: "en-US" };

/** Reference to the organization, complete enough to stand alone on pages without the home graph. */
export const organizationReference = () => ({ "@type": "Organization", "@id": organizationId, name: siteName, url: `${siteUrl}/` });

/** Serializes data for a script element; "<" is escaped so that no stored text can close it. */
export const jsonLd = (data: StructuredData) => JSON.stringify(data).replace(/</g, "\\u003c");

/** Official profiles, only once they are configured and therefore shown in the footer. */
const sameAs = () => { const links = configuredSocialLinks().map(link => link.href); return links.length ? { sameAs: links } : {}; };

/** Site name and organization, published on the home page: `description` is the visible presentation. */
export const homeStructuredData = (locale: Locale, description: string): StructuredData => ({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": websiteId, name: siteName, url: `${siteUrl}/`, inLanguage: languageTags[locale], publisher: { "@id": organizationId } },
    { ...organizationReference(), description, ...sameAs() },
  ],
});

/** Path from the home page to the current page, each step named as on the page. */
export const breadcrumbs = (steps: readonly { name: string; path: string }[]): StructuredData => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: steps.map((step, index) => ({ "@type": "ListItem", position: index + 1, name: step.name, item: `${siteUrl}${step.path}` })),
});
