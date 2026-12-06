import type { MetadataRoute } from "next";
import { en } from "@/content/en";
import { fr } from "@/content/fr";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    { fr: "", en: "" },
    { fr: "/contact", en: "/contact" },
    { fr: `/${fr.legal.notice.slug}`, en: `/${en.legal.notice.slug}` },
    { fr: `/${fr.legal.privacy.slug}`, en: `/${en.legal.privacy.slug}` },
  ];
  return paths.flatMap((path) => {
    const languages = { fr: `${siteUrl}/fr${path.fr}`, en: `${siteUrl}/en${path.en}` };
    return Object.values(languages).map((url) => ({ url, alternates: { languages } }));
  });
}
