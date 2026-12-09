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
  return { type: "legal" as const, name, ...legal[name], paths };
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
  const links = [
    ["https://www.doelys.com", "https://www.doelys.com"],
    ["https://www.ovhcloud.com", "https://www.ovhcloud.com"],
    ["contact@doelys.com", "mailto:contact@doelys.com"],
    [legal.privacy.contact, `mailto:${legal.privacy.contact}`],
    ...(page.name === "notice" ? [[legal.privacy.reference, `/${locale}/${legal.privacy.slug}`]] : []),
  ];
  const pattern = new RegExp(`(${links.map(([label]) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const linkedText = (text: string) => text.split(pattern).map((part, index) => {
    const link = links.find(([label]) => label.toLowerCase() === part.toLowerCase());
    return link ? <a key={index} href={link[1]}>{part}</a> : part;
  });
  const paragraphs = (text: string) => text.split("\n\n").filter(Boolean).map((text, index) => <p key={index}>{linkedText(text)}</p>);
  return (
    <SitePage translatedPath={paths[locale === "fr" ? "en" : "fr"]}>
      <article className="simple-page legal-page" data-section="light">
        <div className="wrap">
          <h1 className="section-title">{title}</h1>
          {page.introduction.map(text => <p key={text}>{linkedText(text)}</p>)}
          {sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              {paragraphs(section.text)}
              {section.subsections?.map(subsection => <div key={subsection.title}>
                <h3>{subsection.title}</h3>{paragraphs(subsection.text)}
              </div>)}
              {section.items && <ul>{section.items.map(item => <li key={item}>{linkedText(item)}</li>)}</ul>}
              {section.table && <div className="legal-table" role="region" aria-label={section.title} tabIndex={0}>
                <table>
                  <caption className="visually-hidden">{section.title}</caption>
                  <thead><tr>{section.table.headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
                  <tbody>{section.table.rows.map(row => <tr key={row[0]}>
                    <th scope="row">{linkedText(row[0])}</th><td>{linkedText(row[1])}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
              {section.after?.map(text => <p key={text}>{linkedText(text)}</p>)}
            </section>
          ))}
        </div>
      </article>
    </SitePage>
  );
}
