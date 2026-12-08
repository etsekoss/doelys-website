import type { CareersContent } from "@/content/careers-fr";
import type { Locale } from "@/lib/locales";

export function CareerError({ status, locale, texts }: { status?: number; locale: Locale; texts: CareersContent }) {
  return <section className="admin-state" role="alert"><h1>{status === 404 ? texts.admin.notFound : texts.admin.title}</h1>
    <p>{status === 403 ? texts.admin.denied : status === 404 ? texts.admin.notFoundText : texts.unavailable}</p>
    <a className="admin-text-button" href={`/${locale}/admin`}>{texts.admin.group}</a>
  </section>;
}
