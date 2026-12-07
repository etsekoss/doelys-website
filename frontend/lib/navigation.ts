import type { Content } from "@/content";
import { institutionalEn } from "@/content/institutional-en";
import { institutionalFr } from "@/content/institutional-fr";
import type { Locale } from "./locales";

export const institutionalContents = { fr: institutionalFr, en: institutionalEn };
export const expertiseNames = ["architecture", "engineering", "modernization", "analytics", "intelligence", "governance"] as const;
export const expertiseAnchor = (name: typeof expertiseNames[number]) => `expertise-${name}`;
export type NavigationLink = { href: string; label: string; sectionId?: string };

export function siteNavigation(content: Content) {
  const { locale } = content;
  const home = `/${locale}`;
  const texts = institutionalContents[locale];
  return {
    primary: [
      { href: `${home}#capacites`, label: content.capabilities.title, sectionId: "capacites" },
      { href: `${home}#realisations`, label: content.work.title, sectionId: "realisations" },
      { href: `${home}/${texts.publications.slug}`, label: texts.publications.title },
    ] satisfies NavigationLink[],
    company: [
      { href: `${home}#pourquoi`, label: content.why.title, sectionId: "pourquoi" },
      { href: `${home}#approche`, label: content.approach.title, sectionId: "approche" },
      { href: `${home}/${texts.careers.slug}`, label: texts.careers.title },
    ] satisfies NavigationLink[],
  };
}

export const institutionalPaths = (page: "publications" | "careers"): Record<Locale, string> => ({
  fr: `/${institutionalFr[page].slug}`, en: `/${institutionalEn[page].slug}`,
});

/** Publication pages live under app/[locale]/publications: both localized slugs equal "publications". */
export const publicationPath = (locale: Locale, slug?: string) =>
  `/${locale}${institutionalPaths("publications")[locale]}${slug ? `/${encodeURIComponent(slug)}` : ""}`;
