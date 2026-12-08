import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";
import { SitePage } from "@/components/site-page";
import { getContent } from "@/content";
import { pageOpenGraph } from "@/lib/metadata";
import { alternates } from "@/lib/site";

const paths = { fr: "/contact", en: "/contact" };

export async function generateMetadata(): Promise<Metadata> {
  const { locale, contact } = await getContent();
  return {
    title: contact.title,
    description: contact.text,
    alternates: alternates(locale, paths),
    openGraph: pageOpenGraph(locale, paths),
  };
}

export default async function ContactPage() {
  const { locale, contact, legal } = await getContent();
  return (
    <SitePage translatedPath="/contact">
      <section className="simple-page" data-section="light">
        <div className="wrap">
          <h1 className="section-title">{contact.title}</h1>
          <p>{contact.text}</p>
          <ContactForm
            locale={locale}
            texts={contact}
            privacy={{ href: `/${locale}/${legal.privacy.slug}`, title: legal.privacy.title }}
          />
        </div>
      </section>
    </SitePage>
  );
}
