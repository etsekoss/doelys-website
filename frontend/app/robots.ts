import type { MetadataRoute } from "next";
import { indexingEnabled, siteUrl } from "@/lib/site";

/**
 * Crawling stays allowed outside production so that search engines can read the "noindex"
 * directive; the sitemap is only announced by the indexable public build. Administration is
 * protected by authentication, never by this file.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: ["/fr/admin", "/en/admin"] },
    ...(indexingEnabled ? { sitemap: `${siteUrl}/sitemap.xml` } : {}),
  };
}
