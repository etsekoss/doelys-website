import type { Metadata } from "next";
import type { Locale } from "./locales";

/** Public address of the site, used in metadata and the sitemap. */
export const siteUrl = process.env.SITE_URL ?? "http://localhost:3000";

/** Canonical address of a page and its equivalent in each language. */
export const alternates = (
  locale: Locale,
  paths: Record<Locale, string>,
): Metadata["alternates"] => ({
  canonical: `/${locale}${paths[locale]}`,
  languages: { fr: `/fr${paths.fr}`, en: `/en${paths.en}`, "x-default": `/fr${paths.fr}` },
});
