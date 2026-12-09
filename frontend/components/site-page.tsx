import type { ReactNode } from "react";
import { getContent } from "@/content";
import { institutionalContents, siteNavigation } from "@/lib/navigation";
import { ContactDialog } from "./contact-dialog";
import type { LanguageTarget } from "./language-switch";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

type Props = {
  children: ReactNode;
  /** Path of the same page in the other language, after the language code. */
  translatedPath?: string;
  headerTheme?: "light" | "dark";
};

/** Header, footer and contact window shared by every page. */
export async function SitePage({ children, translatedPath = "", headerTheme = "light" }: Props) {
  const content = await getContent();
  const { locale, navigation, otherLanguage } = content;
  const lang = locale === "fr" ? "en" : "fr";
  const { primary, company } = siteNavigation(content);
  const language: LanguageTarget = { ...otherLanguage, lang, href: `/${lang}${translatedPath}` };
  const { privacy } = content.legal;

  return (
    <>
      <a className="skip-link" href="#main">
        {navigation.skip}
      </a>
      <SiteHeader
        home={`/${locale}`}
        links={primary}
        company={{ label: institutionalContents[locale].company, links: company }}
        labels={navigation}
        signature={content.signature}
        otherLanguage={language}
        contactHref={`/${locale}/contact`}
        initialTheme={headerTheme}
      />
      <main id="main">{children}</main>
      <SiteFooter otherLanguage={language} />
      <ContactDialog
        locale={locale}
        texts={content.contact}
        privacy={{ href: `/${locale}/${privacy.slug}`, title: privacy.title }}
      />
    </>
  );
}
