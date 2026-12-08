import type { MetadataRoute } from "next";
import { en } from "@/content/en";
import { fr } from "@/content/fr";
import { publicSitemap } from "@/lib/editorial-api";
import { jobSitemap } from "@/lib/careers-api";
import { careersPath } from "@/lib/careers-types";
import type { SitemapEntry } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";
import { institutionalPaths, publicationPath } from "@/lib/navigation";
import { defaultLanguagePath, siteUrl } from "@/lib/site";

/** Published articles change without a rebuild, so the sitemap is generated on each request. */
export const dynamic = "force-dynamic";

/**
 * One entry per published version, with the same language alternates as the page itself: the
 * French version, or the only one published, is the default for other languages.
 */
function versions(entries: SitemapEntry[], path: (locale: Locale, slug: string) => string): MetadataRoute.Sitemap {
  const languages = new Map<string, Record<string, string>>();
  for (const entry of entries)
    languages.set(entry.id, { ...languages.get(entry.id), [entry.locale]: `${siteUrl}${path(entry.locale, entry.slug)}` });
  return entries.map(entry => {
    const url = `${siteUrl}${path(entry.locale, entry.slug)}`, alternates = languages.get(entry.id)!;
    return { url, lastModified: entry.updated_at, alternates: { languages: { ...alternates, "x-default": alternates.fr ?? url } } };
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = [
    { fr: "", en: "" },
    { fr: "/contact", en: "/contact" },
    institutionalPaths("publications"),
    institutionalPaths("careers"),
    { fr: `/${fr.legal.notice.slug}`, en: `/${en.legal.notice.slug}` },
    { fr: `/${fr.legal.privacy.slug}`, en: `/${en.legal.privacy.slug}` },
  ];
  const pages = paths.flatMap((path) => {
    const urls = { fr: `${siteUrl}/fr${path.fr}`, en: `${siteUrl}/en${path.en}` };
    const languages = { ...urls, "x-default": `${siteUrl}${defaultLanguagePath(`/fr${path.fr}`)}` };
    return Object.values(urls).map((url) => ({ url, alternates: { languages } }));
  });
  // Drafts, previews, private media and administration never appear; an unavailable API keeps the fixed pages.
  const [articles, jobs] = await Promise.all([publicSitemap().catch(() => []), jobSitemap().catch(() => [])]);
  return [...pages, ...versions(articles, publicationPath), ...versions(jobs, careersPath)];
}
