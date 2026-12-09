import type { Metadata } from "next";
import shareImage from "@/images/doelys-share.png";
import type { Locale } from "./locales";
import { siteName } from "./site";

type OpenGraph = NonNullable<Metadata["openGraph"]>;
// Open Graph types (website, article…) form a union: omit the shared fields from each member.
type PageValues = OpenGraph extends infer T ? T extends unknown ? Partial<Omit<T, "url" | "locale" | "siteName">> : never : never;

export const openGraphLocales: Record<Locale, string> = { fr: "fr_FR", en: "en_US" };

/** Provisional share preview until the final logo is approved (see docs/contenus.md). */
export const defaultShareImage = {
  url: shareImage.src, width: shareImage.width, height: shareImage.height, alt: "DOELYS — Think higher. Build better.",
};

/**
 * Open Graph fields shared by every public page. Next.js replaces rather than merges a parent's
 * Open Graph object, so each page builds its own from here. `languages` lists every language in
 * which the page exists, its own included.
 */
export function openGraph(
  locale: Locale,
  url: string,
  languages: readonly Locale[],
  values: PageValues = {},
): Metadata["openGraph"] {
  const alternateLocale = languages.filter(language => language !== locale).map(language => openGraphLocales[language]);
  return {
    type: "website", siteName, url, locale: openGraphLocales[locale],
    ...(alternateLocale.length ? { alternateLocale } : {}),
    images: [defaultShareImage],
    ...values,
  } as OpenGraph;
}

/** Open Graph fields of a page that exists in both languages under `paths`. */
export const pageOpenGraph = (locale: Locale, paths: Record<Locale, string>) =>
  openGraph(locale, `/${locale}${paths[locale]}`, ["fr", "en"]);
