import type { NewsletterContent } from "@/content/newsletter-fr";
import type { Locale } from "@/lib/locales";

/** Access refused, missing campaign, invalid filters or unavailable service. */
export function NewsletterError({ status, texts, locale, retry }: {
  status?: number; texts: NewsletterContent["admin"]; locale: Locale; retry?: string;
}) {
  const message = status === 403 ? texts.deniedText : status === 404 ? texts.notFoundText : status === 422 ? texts.invalidFilters : texts.unavailable;
  return <section className="admin-state" role="alert">
    <h1>{status === 404 ? texts.notFound : texts.group}</h1>
    <p>{message}</p>
    <a className="admin-text-button" href={retry ?? `/${locale}/admin`}>{status === 422 ? texts.reset : texts.backToAdmin}</a>
  </section>;
}
