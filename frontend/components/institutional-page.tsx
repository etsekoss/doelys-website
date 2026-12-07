import { getContent } from "@/content";
import { institutionalContents, institutionalPaths } from "@/lib/navigation";
import { Contact } from "./sections/contact";
import { SitePage } from "./site-page";

export async function InstitutionalPage({ name }: { name: "publications" | "careers" }) {
  const content = await getContent();
  const { locale } = content;
  const texts = institutionalContents[locale];
  const page = texts[name];
  const other = locale === "fr" ? "en" : "fr";
  return (
    <SitePage translatedPath={institutionalPaths(name)[other]}>
      <article className="simple-page institutional-page" data-section="light">
        <div className="wrap">
          <p className="institutional-eyebrow">DOELYS</p>
          <h1 className="section-title">{page.title}</h1>
          <p className="institutional-intro">{page.description}</p>
          {name === "careers" && <section className="institutional-philosophy">
            <h2>{texts.careers.philosophy}</h2>
            <p>{content.why.text}</p>
          </section>}
          <section className="institutional-empty">
            <h2>{page.emptyTitle}</h2>
            <p>{page.emptyText}</p>
            <a href={`/${locale}`}>{texts.back}</a>
          </section>
        </div>
      </article>
      <Contact />
    </SitePage>
  );
}
