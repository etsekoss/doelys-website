import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { editorialEn } from "@/content/editorial-en";
import { editorialFr } from "@/content/editorial-fr";
import { PublicationCard } from "@/components/editorial/article-card";
import { Contact } from "@/components/sections/contact";
import { SitePage } from "@/components/site-page";
import { publicArticles } from "@/lib/editorial-api";
import { editorialSlug, type ArticlePage } from "@/lib/editorial-types";
import { institutionalContents, institutionalPaths, publicationPath } from "@/lib/navigation";
import { pageOpenGraph } from "@/lib/metadata";
import { alternates } from "@/lib/site";

/** Published content changes without a rebuild: render each request with fresh data. */
export const dynamic = "force-dynamic";

type Props = PageProps<"/[locale]/publications">;
type Filters = { q: string; category: string; page: number; translationMissing: boolean };

function readFilters(params: Awaited<Props["searchParams"]>): Filters {
  const text = (value: unknown) => typeof value === "string" ? value : "";
  const category = text(params.category), page = text(params.page);
  return {
    q: text(params.q).trim().slice(0, 120),
    category: editorialSlug(category) ? category : "",
    page: /^[1-9][0-9]{0,5}$/.test(page) ? Number(page) : 1,
    translationMissing: params.translation === "missing",
  };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { locale } = await getContent();
  const { title, description } = institutionalContents[locale].publications;
  const filters = readFilters(await searchParams);
  return {
    title, description, alternates: alternates(locale, institutionalPaths("publications")),
    openGraph: pageOpenGraph(locale, institutionalPaths("publications")),
    // Searches, filters and later pages stay reachable but are not indexed as separate pages.
    ...(filters.q || filters.category || filters.page > 1 ? { robots: { index: false, follow: true } } : {}),
  };
}

async function loadPage(locale: "fr" | "en", filters: Filters): Promise<ArticlePage> {
  const query = new URLSearchParams({ page: String(filters.page), page_size: "12" });
  if (filters.q) query.set("q", filters.q);
  if (filters.category) {
    const { categories } = await publicArticles(locale, new URLSearchParams({ page_size: "1" }));
    const category = categories.find(item => item.slug === filters.category);
    if (!category) return { items: [], total: 0, page: filters.page, page_size: 12, categories };
    query.set("category", category.id);
  }
  return publicArticles(locale, query);
}

export default async function PublicationsPage({ searchParams }: Props) {
  const { locale } = await getContent();
  const texts = locale === "fr" ? editorialFr : editorialEn;
  const page = institutionalContents[locale].publications;
  const filters = readFilters(await searchParams);
  const filtered = Boolean(filters.q || filters.category);
  const base = publicationPath(locale);
  let result: ArticlePage | null = null;
  try { result = await loadPage(locale, filters); } catch { /* Rendered below as a temporary unavailability. */ }
  const pages = result ? Math.max(1, Math.ceil(result.total / result.page_size)) : 1;
  const href = (target: number, category = filters.category) => {
    const query = new URLSearchParams({ ...(filters.q ? { q: filters.q } : {}), ...(category ? { category } : {}) });
    if (target > 1) query.set("page", String(target));
    return query.size ? `${base}?${query}` : base;
  };
  const count = (total: number) => total === 1 ? texts.resultCount.one : texts.resultCount.other.replace("{count}", String(total));
  if (result && result.total > 0 && filters.page > pages) redirect(href(pages));
  const featured = result && !filtered && result.page === 1 && result.items[0]?.featured ? result.items[0] : null;
  const items = result ? result.items.filter(item => item !== featured) : [];
  const empty = result !== null && result.total === 0 && !filtered && result.categories.length === 0;
  const other = locale === "fr" ? "en" : "fr";

  return (
    <SitePage translatedPath={institutionalPaths("publications")[other]}>
      <div className="publications-page" data-section="light">
        <div className="wrap">
          <header className="institutional-page publications-header">
            <p className="institutional-eyebrow">DOELYS</p>
            <h1 className="section-title">{page.title}</h1>
            <p className="institutional-intro">{page.description}</p>
            {empty && <section className="institutional-empty">
              <h2>{page.emptyTitle}</h2>
              <p>{page.emptyText}</p>
              <a href={`/${locale}`}>{institutionalContents[locale].back}</a>
            </section>}
          </header>
          {filters.translationMissing && <p className="publications-notice" role="status">{texts.translationMissing}</p>}
          {result === null && <p className="publications-notice" role="alert">{texts.unavailable}</p>}
          {result !== null && !empty && <>
            <div className="publication-tools">
              <form className="publication-search" method="get" action={base} role="search">
                <label className="visually-hidden" htmlFor="publication-query">{texts.searchLabel}</label>
                <span className="publication-search-field">
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
                  <input id="publication-query" name="q" type="search" defaultValue={filters.q} maxLength={120} placeholder={texts.searchLabel} />
                </span>
                {filters.category && <input type="hidden" name="category" value={filters.category} />}
                <button className="button" type="submit">{texts.search}</button>
              </form>
              {result.categories.length > 0 && <nav className="publication-categories" aria-label={texts.categoriesNav}>
                <ul>
                  <li><a href={href(1, "")} aria-current={filters.category ? undefined : "page"}>{texts.allCategories}</a></li>
                  {result.categories.map(category => <li key={category.id}>
                    <a href={href(1, category.slug)} aria-current={filters.category === category.slug ? "page" : undefined}>{category.name}</a>
                  </li>)}
                </ul>
              </nav>}
              <p className="publication-count">
                <span>{count(result.total)}</span>
                {filtered && <a href={base}>{texts.clear}</a>}
              </p>
            </div>
            {featured && <PublicationCard article={featured} texts={texts} featured />}
            {items.length > 0
              ? <ul className="publication-grid">{items.map(item => <li key={item.id}><PublicationCard article={item} texts={texts} /></li>)}</ul>
              : !featured && <p className="publications-notice" role="status">{filtered ? texts.noResults : texts.noPublications}</p>}
            {pages > 1 && <nav className="publication-pagination" aria-label={texts.page}>
              {result.page > 1 ? <a href={href(result.page - 1)} rel="prev">{texts.previous}</a> : <span />}
              <span>{texts.page} {result.page} / {pages}</span>
              {result.page < pages ? <a href={href(result.page + 1)} rel="next">{texts.next}</a> : <span />}
            </nav>}
          </>}
        </div>
      </div>
      <Contact />
    </SitePage>
  );
}
