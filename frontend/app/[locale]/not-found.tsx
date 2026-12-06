import { SitePage } from "@/components/site-page";
import { getContent } from "@/content";

export default async function NotFound() {
  const { locale, notFound } = await getContent();
  return (
    <SitePage>
      <section className="simple-page" data-section="light">
        <div className="wrap">
          <h1 className="section-title">{notFound.title}</h1>
          <p>{notFound.text}</p>
          <a className="button bg-navy text-white" href={`/${locale}`}>
            {notFound.link}
          </a>
        </div>
      </section>
    </SitePage>
  );
}
