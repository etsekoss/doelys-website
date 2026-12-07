import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getContent } from "@/content";
import { editorialEn } from "@/content/editorial-en";
import { editorialFr } from "@/content/editorial-fr";
import { PublicationCard } from "@/components/editorial/article-card";
import { ArticleView } from "@/components/editorial/article-view";
import { Contact } from "@/components/sections/contact";
import { SitePage } from "@/components/site-page";
import { AdminApiError } from "@/lib/admin-api";
import { publicRedirect, readPublicArticle, relatedArticles } from "@/lib/editorial-api";
import { editorialSlug, publicImageSrc, type Article, type ArticleCard } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";
import { institutionalPaths, publicationPath } from "@/lib/navigation";
import { siteUrl } from "@/lib/site";

/** Published content changes without a rebuild: render each request with fresh data. */
export const dynamic = "force-dynamic";

type Props = PageProps<"/[locale]/publications/[slug]">;
type Loaded = { article: Article } | { missing: true } | { unavailable: true };

/**
 * A former address of a published article answers with a permanent redirect to its current
 * address (308, which search engines treat like a 301). The API always returns the current slug,
 * so redirects never chain.
 */
async function load(locale: Locale, params: Props["params"]): Promise<Loaded> {
  const { slug } = await params;
  if (!editorialSlug(slug)) return { missing: true };
  let current: string | null;
  try {
    return { article: await readPublicArticle(locale, slug) };
  } catch (error) {
    if (!(error instanceof AdminApiError && error.status === 404)) return { unavailable: true };
  }
  try { current = await publicRedirect(locale, slug); } catch { return { unavailable: true }; }
  if (current && current !== slug && editorialSlug(current)) permanentRedirect(publicationPath(locale, current));
  return { missing: true };
}

/** Equivalent published address in each language; unpublished translations are left out. */
function languagePaths(article: Article) {
  return Object.fromEntries(Object.entries(article.translations).map(([language, slug]) =>
    [language, publicationPath(language as Locale, slug)])) as Partial<Record<Locale, string>>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const content = await getContent();
  const texts = content.locale === "fr" ? editorialFr : editorialEn;
  const loaded = await load(content.locale, params);
  if ("missing" in loaded) return { title: content.notFound.title, robots: { index: false } };
  if ("unavailable" in loaded) return { title: texts.unavailable, robots: { index: false } };
  const { article } = loaded;
  const paths = languagePaths(article);
  const canonical = publicationPath(article.locale, article.slug);
  const title = article.seo_title || article.title, description = article.seo_description || article.description;
  return {
    title, description,
    alternates: { canonical, languages: { ...paths, "x-default": paths.fr ?? canonical } },
    openGraph: {
      type: "article", title, description, url: canonical, locale: article.locale,
      publishedTime: article.published_at ?? undefined, modifiedTime: article.updated_at,
      authors: article.author ? [article.author.name] : undefined, section: article.category?.name,
      images: article.cover ? [{ url: publicImageSrc(article.locale, article.cover.id), width: article.cover.width,
        height: article.cover.height, alt: article.cover_alt }] : undefined,
    },
  };
}

function structuredData(article: Article) {
  const url = `${siteUrl}${publicationPath(article.locale, article.slug)}`;
  const data = {
    "@context": "https://schema.org", "@type": "Article", headline: article.title, description: article.description,
    inLanguage: article.locale === "fr" ? "fr-FR" : "en-US", url, mainEntityOfPage: url,
    datePublished: article.published_at ?? undefined, dateModified: article.updated_at,
    articleSection: article.category?.name,
    author: article.author ? { "@type": article.author.kind === "organization" ? "Organization" : "Person", name: article.author.name } : undefined,
    publisher: { "@type": "Organization", name: "DOELYS", url: siteUrl },
    image: article.cover ? [`${siteUrl}${publicImageSrc(article.locale, article.cover.id)}`] : undefined,
  };
  // Escape "<" so that no stored text can close the script element.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default async function PublicationArticle({ params }: Props) {
  const { locale } = await getContent();
  const texts = locale === "fr" ? editorialFr : editorialEn;
  const loaded = await load(locale, params);
  if ("missing" in loaded) notFound();
  const other = locale === "fr" ? "en" : "fr";
  if ("unavailable" in loaded) return <SitePage translatedPath={institutionalPaths("publications")[other]}>
    <section className="simple-page" data-section="light"><div className="wrap">
      <h1 className="section-title">{texts.unavailable}</h1>
      <a className="admin-text-button" href={publicationPath(locale)}>{texts.back}</a>
    </div></section>
  </SitePage>;
  const { article } = loaded;
  let related: ArticleCard[] = [];
  try { related = await relatedArticles(article); } catch { /* Suggestions are optional. */ }
  const translated = article.translations[other];
  // Without a published translation, the language link leads to the other list with a notice.
  const translatedPath = translated
    ? `${institutionalPaths("publications")[other]}/${encodeURIComponent(translated)}`
    : `${institutionalPaths("publications")[other]}?translation=missing`;
  return (
    <SitePage translatedPath={translatedPath}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(article) }} />
      <ArticleView article={article} texts={texts} imageSrc={id => publicImageSrc(locale, id)}
        back={{ href: publicationPath(locale), label: texts.back }} />
      {related.length > 0 && <section className="publication-related" data-section="light" aria-labelledby="related-title">
        <div className="wrap">
          <h2 id="related-title" className="section-title">{texts.related}</h2>
          <ul className="publication-grid">{related.map(item => <li key={item.id}><PublicationCard article={item} texts={texts} level={3} /></li>)}</ul>
        </div>
      </section>}
      <Contact />
    </SitePage>
  );
}
