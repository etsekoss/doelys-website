import type { MetadataRoute } from "next";
import { en } from "@/content/en";
import { fr } from "@/content/fr";
import { publicSitemap } from "@/lib/editorial-api";
import { jobSitemap } from "@/lib/careers-api";
import { careersPath } from "@/lib/careers-types";
import type { SitemapEntry } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";
import { institutionalPaths, publicationPath } from "@/lib/navigation";
import { siteUrl } from "@/lib/site";

/** Published articles change without a rebuild, so the sitemap is generated on each request. */
export const dynamic = "force-dynamic";

/** Only published translations: drafts, previews, private media and administration never appear. */
async function articles(): Promise<MetadataRoute.Sitemap> {
  let entries: SitemapEntry[];
  try { entries = await publicSitemap(); } catch { return []; }
  const versions = new Map<string, Partial<Record<Locale, string>>>();
  for (const entry of entries)
    versions.set(entry.id, { ...versions.get(entry.id), [entry.locale]: `${siteUrl}${publicationPath(entry.locale, entry.slug)}` });
  return entries.map(entry => ({
    url: `${siteUrl}${publicationPath(entry.locale, entry.slug)}`,
    lastModified: entry.updated_at,
    alternates: { languages: versions.get(entry.id) },
  }));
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
    const languages = { fr: `${siteUrl}/fr${path.fr}`, en: `${siteUrl}/en${path.en}` };
    return Object.values(languages).map((url) => ({ url, alternates: { languages } }));
  });
  let jobs: SitemapEntry[] = [];
  try { jobs = await jobSitemap(); } catch { /* Preserve fixed pages when the API is unavailable. */ }
  const versions = new Map<string, Partial<Record<Locale, string>>>();
  for (const entry of jobs) versions.set(entry.id, { ...versions.get(entry.id), [entry.locale]: `${siteUrl}${careersPath(entry.locale, entry.slug)}` });
  return [...pages, ...(await articles()), ...jobs.map(entry => ({
    url: `${siteUrl}${careersPath(entry.locale, entry.slug)}`, lastModified: entry.updated_at,
    alternates: { languages: versions.get(entry.id) },
  }))];
}
