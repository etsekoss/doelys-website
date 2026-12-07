import { getContent, type Content } from "@/content";
import { expertiseAnchor, expertiseNames, institutionalContents, siteNavigation } from "@/lib/navigation";
import { configuredSocialLinks } from "@/lib/social-links";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { Icon } from "./icon";
import { NewsletterForm } from "./newsletter-form";
import { SocialIcon } from "./social-icon";

export async function SiteFooter({ otherLanguage }: {
  otherLanguage: Content["otherLanguage"] & { href: string; lang: string };
}) {
  const content = await getContent();
  const { locale, navigation, legal, signature, capabilities } = content;
  const home = `/${locale}`;
  const texts = institutionalContents[locale];
  const { primary, company } = siteNavigation(content);
  const socials = configuredSocialLinks();
  return (
    <footer className="footer" data-section="dark">
      <div className="wrap footer-top">
        <div className="footer-brand">
          <a className="logo" href={home} aria-label={navigation.home}>DOELYS</a>
          <p className="footer-signature">{signature}</p>
          <div className="footer-newsletter">
            <p className="footer-heading">{texts.newsletter}</p>
            <p>{texts.newsletterText}</p>
            <NewsletterForm
              locale={locale}
              texts={(locale === "fr" ? newsletterFr : newsletterEn).form}
              privacy={{ href: `${home}/${legal.privacy.slug}`, title: legal.privacy.title }}
            />
          </div>
        </div>
        <nav className="footer-group" aria-label={texts.expertise}>
          <p className="footer-heading">{texts.expertise}</p>
          {expertiseNames.map(name => <a key={name} href={`${home}#${expertiseAnchor(name)}`}>{capabilities[name].title}</a>)}
        </nav>
        <nav className="footer-group" aria-label={texts.resources}>
          <p className="footer-heading">{texts.resources}</p>
          <a href="https://restovaer.com/" target="_blank" rel="noopener noreferrer">
            Restovaer<span className="sr-only">{navigation.newWindow}</span><Icon name="external" />
          </a>
          <a href={primary[2].href}>{texts.publications.title}</a>
        </nav>
        <nav className="footer-group" aria-label={texts.company}>
          <p className="footer-heading">{texts.company}</p>
          {company.map(link => <a key={link.href} href={link.href}>{link.label}</a>)}
          <a href={`${home}/contact`} data-contact>{navigation.contactUs}</a>
        </nav>
      </div>
      <div className="wrap footer-utilities">
        {socials.length > 0 && <nav className="footer-social" aria-label={texts.follow}>
          <span>{texts.follow}</span>
          {socials.map(link => <a key={link.name} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`${link.label} ${navigation.newWindow}`}>
            <SocialIcon name={link.name} />
          </a>)}
        </nav>}
        <div className="footer-controls">
          <span>{texts.language}</span>
          <a className="footer-language" href={otherLanguage.href} hrefLang={otherLanguage.lang} lang={otherLanguage.lang} title={otherLanguage.name}>{otherLanguage.label}</a>
          <a className="back-to-top" href="#top" aria-label={navigation.backToTop}><Icon name="up" /></a>
        </div>
      </div>
      <div className="wrap footer-bottom">
        <span>© 2026 DOELYS</span>
        <span className="footer-legal">{[legal.notice, legal.privacy].map(({ slug, title }) => <a key={slug} href={`${home}/${slug}`}>{title}</a>)}</span>
      </div>
    </footer>
  );
}
