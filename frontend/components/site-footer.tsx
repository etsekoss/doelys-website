import { getContent } from "@/content";
import { Icon } from "./icon";

export async function SiteFooter({ links }: { links: { id: string; label: string }[] }) {
  const { locale, navigation, legal } = await getContent();
  const home = `/${locale}`;

  return (
    <footer className="footer" data-section="dark">
      <div className="wrap footer-top">
        <nav className="footer-group" aria-label={navigation.footer}>
          <p>{navigation.footerNavigation}</p>
          {links.map(({ id, label }) => (
            <a key={id} href={`${home}#${id}`}>
              {label}
            </a>
          ))}
        </nav>
        <div className="footer-group">
          <p>{navigation.footerProduct}</p>
          <a href="https://restovaer.com/" target="_blank" rel="noopener">
            Restovaer
            <span className="sr-only">{navigation.newWindow}</span>
            <Icon name="external" />
          </a>
        </div>
        <div className="footer-group">
          <p>{navigation.contact}</p>
          <a href={`${home}/contact`} data-contact>
            {navigation.contactUs}
          </a>
        </div>
        <a className="back-to-top" href="#top" aria-label={navigation.backToTop}>
          <Icon name="up" />
        </a>
      </div>
      <p className="footer-name" aria-hidden="true">
        DOELYS
      </p>
      <div className="wrap">
        <div className="footer-bottom">
          <span>
            © 2026 <span className="sr-only">DOELYS</span>
          </span>
          <span className="footer-legal">
            {[legal.notice, legal.privacy].map(({ slug, title }) => (
              <a key={slug} href={`${home}/${slug}`}>
                {title}
              </a>
            ))}
          </span>
        </div>
      </div>
    </footer>
  );
}
