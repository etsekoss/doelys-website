import type { Metadata } from "next";
import type { Locale } from "./locales";

/**
 * Public address of the site, used in metadata, the sitemap and same-origin checks. Prerendered
 * pages read it at build time: a production build must receive the public address.
 */
export const siteUrl = process.env.SITE_URL ?? "http://localhost:3000";

/**
 * Search engines may index the site only where this is explicitly enabled: the public production
 * build. Development, test and preview builds answer "noindex" everywhere. Read at build time for
 * prerendered pages and response headers. This is not an access control: private areas keep
 * their authentication.
 */
export const indexingEnabled = process.env.SITE_INDEXING_ENABLED === "true";

export const siteName = "DOELYS";

/**
 * Address announced to visitors whose language has no version. The proxy sends them to French;
 * for the home page the root address itself redirects each visitor to their language.
 */
export const defaultLanguagePath = (frenchPath: string) => frenchPath === "/fr" ? "/" : frenchPath;

/** Canonical address of a page and its equivalent in each language. */
export const alternates = (
  locale: Locale,
  paths: Record<Locale, string>,
): Metadata["alternates"] => ({
  canonical: `/${locale}${paths[locale]}`,
  languages: { fr: `/fr${paths.fr}`, en: `/en${paths.en}`, "x-default": defaultLanguagePath(`/fr${paths.fr}`) },
});
