import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SitePage } from "@/components/site-page";
import { InstitutionalPage } from "@/components/institutional-page";
import { contents, getContent } from "@/content";
import { isLocale } from "@/lib/locales";
import { alternates } from "@/lib/site";
import { institutionalContents, institutionalPaths } from "@/lib/navigation";

/** Localized legal and institutional pages; other paths return a translated 404. */
type Props = PageProps<"/[locale]/[...slug]">;

const pages = ["notice", "privacy"] as const;

async function findPage(params: Props["params"]) {
  const { slug } = await params;
  const { legal, locale } = await getContent();
  const name = pages.find((page) => legal[page].slug === slug.join("/"));
  if (!name) {
    // Publications have their own dynamic routes under app/[locale]/publications.
    const institutional = (["careers"] as const).find(page => institutionalContents[locale][page].slug === slug.join("/"));
    if (!institutional) return;
    return { type: "institutional" as const, name: institutional, ...institutionalContents[locale][institutional], paths: institutionalPaths(institutional) };
  }
  const paths = {
    fr: `/${contents.fr.legal[name].slug}`,
    en: `/${contents.en.legal[name].slug}`,
  };
  return { type: "legal" as const, ...legal[name], paths };
}

export function generateStaticParams({ params }: { params: { locale: string } }) {
  if (!isLocale(params.locale)) return [];
  const locale = params.locale;
  const { legal } = contents[locale];
  return [
    ...pages.map((page) => ({ slug: [legal[page].slug] })),
    { slug: [institutionalContents[locale].careers.slug] },
  ];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const content = await getContent();
  const page = await findPage(params);
  // notFound() here would give the 404 page the home page title: the page itself calls it.
  if (!page) return { title: content.notFound.title };
  return { title: page.title, ...(page.type === "institutional" ? { description: page.description } : {}), alternates: alternates(content.locale, page.paths) };
}

export default async function LegalPage({ params }: Props) {
  const { locale, legal } = await getContent();
  const page = await findPage(params);
  if (!page) notFound();
  if (page.type === "institutional") return <InstitutionalPage name={page.name} />;
  const { title, sections, paths } = page;
  return (
    <SitePage translatedPath={paths[locale === "fr" ? "en" : "fr"]}>
      <article className="simple-page" data-section="light">
        <div className="wrap">
          <h1 className="section-title">{title}</h1>
          {sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              {section.text ? (
                <p>{section.text}</p>
              ) : (
                <p className="to-complete">{legal.pending}</p>
              )}
            </section>
          ))}
        </div>
      </article>
    </SitePage>
  );
}
