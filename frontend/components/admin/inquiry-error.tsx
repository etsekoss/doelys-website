import type { InquiriesContent } from "@/content/inquiries-fr";
import type { AdminContent } from "@/content/admin-fr";
import { AdminApiError } from "@/lib/admin-api";
import { AdminUnavailable } from "./unavailable";

export function InquiryError({ error, texts, adminTexts, href }: {
  error: unknown; texts: InquiriesContent; adminTexts: AdminContent; href: string;
}) {
  if (error instanceof AdminApiError && [403, 404, 422].includes(error.status)) {
    return <section className="admin-panel">
      <h1 className="section-title">{error.status === 403 ? texts.deniedTitle : error.status === 404 ? texts.notFound : texts.title}</h1>
      <p role="alert">{error.status === 403 ? texts.deniedText : error.status === 404 ? texts.notFoundText : texts.invalidFilters}</p>
      <a className="admin-text-button" href={href}>{error.status === 422 ? texts.reset : texts.overview}</a>
    </section>;
  }
  return <AdminUnavailable texts={adminTexts} href={href} />;
}
