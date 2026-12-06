import type { ReactNode } from "react";
import { getContent } from "@/content";
import { ContactDialog } from "./contact-dialog";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

type Props = {
  children: ReactNode;
  /** Path of the same page in the other language, after the language code. */
  translatedPath?: string;
};

/** Header, footer and contact window shared by every page. */
export async function SitePage({ children, translatedPath = "" }: Props) {
  const content = await getContent();
  const { locale, navigation, otherLanguage } = content;
  const lang = locale === "fr" ? "en" : "fr";
  const links = [
    { id: "pourquoi", label: content.why.title },
    { id: "capacites", label: content.capabilities.title },
    { id: "realisations", label: content.work.title },
    { id: "approche", label: content.approach.title },
  ];
  const { privacy } = content.legal;

  return (
    <>
      <a className="skip-link" href="#main">
        {navigation.skip}
      </a>
      <SiteHeader
        home={`/${locale}`}
        links={links}
        labels={navigation}
        signature={content.signature}
        otherLanguage={{ ...otherLanguage, lang, href: `/${lang}${translatedPath}` }}
        contactHref={`/${locale}/contact`}
      />
      <main id="main">{children}</main>
      <SiteFooter links={links} />
      <ContactDialog
        locale={locale}
        texts={content.contact}
        privacy={{ href: `/${locale}/${privacy.slug}`, title: privacy.title }}
      />
    </>
  );
}
