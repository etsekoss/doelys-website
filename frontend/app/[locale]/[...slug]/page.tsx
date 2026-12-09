import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SitePage } from "@/components/site-page";
import { contents, getContent } from "@/content";
import { isLocale } from "@/lib/locales";
import { pageOpenGraph } from "@/lib/metadata";
import { alternates } from "@/lib/site";

/** Localized legal and institutional pages; other paths return a translated 404. */
type Props = PageProps<"/[locale]/[...slug]">;

const pages = ["notice", "privacy"] as const;

async function findPage(params: Props["params"]) {
  const { slug } = await params;
  const { legal } = await getContent();
  const name = pages.find((page) => legal[page].slug === slug.join("/"));
  if (!name) return;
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
  ];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const content = await getContent();
  const page = await findPage(params);
  // notFound() here would give the 404 page the home page title: the page itself calls it.
  if (!page) return { title: content.notFound.title };
  return { title: page.title, alternates: alternates(content.locale, page.paths), openGraph: pageOpenGraph(content.locale, page.paths) };
}

export default async function LegalPage({ params }: Props) {
  const { locale, legal } = await getContent();
  const page = await findPage(params);
  if (!page) notFound();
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
                  <p>{section.text.split(legal.privacy.contact).map((part, index) => (
                    <span key={index}>{index > 0 && <a href={`mailto:${legal.privacy.contact}`}>{legal.privacy.contact}</a>}{part}</span>
                  ))}</p>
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
