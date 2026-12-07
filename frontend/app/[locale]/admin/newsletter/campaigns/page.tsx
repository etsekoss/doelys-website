import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { CreateCampaign } from "@/components/admin/newsletter/create-campaign";
import { NewsletterError } from "@/components/admin/newsletter/newsletter-error";
import { AdminWorkspace } from "@/components/admin/workspace";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { getNewsletterSession, newsletterRequest } from "@/lib/newsletter-admin";
import { adminDateTime, campaignStatuses, type CampaignPage, type CampaignStatus, type CampaignSummary } from "@/lib/newsletter-types";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? newsletterFr : newsletterEn).admin.campaigns };
}

export default async function CampaignsPage({ searchParams }: PageProps<"/[locale]/admin/newsletter/campaigns">) {
  const { locale } = await getContent();
  const texts = (locale === "fr" ? newsletterFr : newsletterEn).admin, t = texts.campaignList;
  const base = `/${locale}/admin/newsletter/campaigns`;
  const params = await searchParams;
  let session, data: CampaignPage;
  let status = "";
  try {
    session = await getNewsletterSession();
    if (session) {
      const page = params.page ?? "1";
      status = typeof params.status === "string" ? params.status : "";
      if (typeof page !== "string" || !/^[1-9][0-9]{0,3}$/.test(page) || (status && !campaignStatuses.includes(status as CampaignStatus))) {
        throw new AdminApiError(422);
      }
      data = await newsletterRequest<CampaignPage>("/campaigns", { query: new URLSearchParams({ page, ...(status ? { status } : {}) }) });
    }
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    const code = error instanceof AdminApiError ? error.status : undefined;
    return <NewsletterError status={code} texts={texts} locale={locale} retry={code === 422 ? base : undefined} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const result = data!;
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  const pages = Math.max(1, Math.ceil(result.total / result.page_size));
  const pageHref = (page: number) => `${base}?${new URLSearchParams({ page: String(page), ...(status ? { status } : {}) })}`;
  if (result.page > pages) redirect(pageHref(pages));
  const when = (item: CampaignSummary) => {
    const date = (iso: string) => adminDateTime(locale, iso);
    if (item.completed_at) return t.completedAt.replace("{date}", date(item.completed_at));
    if (item.launched_at) return t.launchedAt.replace("{date}", date(item.launched_at));
    if (item.scheduled_at) return t.scheduledFor.replace("{date}", date(item.scheduled_at));
    return t.updatedAt.replace("{date}", date(item.updated_at));
  };
  const total = (item: CampaignSummary) => Object.entries(item.stats)
    .filter(([key]) => ["pending", "sent", "failed", "skipped", "cancelled"].includes(key)).reduce((sum, [, value]) => sum + value, 0);
  return <AdminWorkspace locale={locale} session={session} active="campaigns">
    <div className="admin-heading admin-heading-actions">
      <div><p className="admin-eyebrow">{texts.group}</p><h1 className="section-title">{texts.campaigns}</h1><p className="admin-hint">{t.description}</p></div>
      <CreateCampaign locale={locale} csrf={csrf} texts={texts} />
    </div>
    {params.notice === "deleted" && <p className="admin-notice" role="status">{t.deleted}</p>}
    <form className="inquiry-filters" method="get" action={base} aria-label={texts.filters}>
      <div><label htmlFor="campaign-status">{texts.status}</label><select id="campaign-status" name="status" defaultValue={status}>
        <option value="">{texts.allStatuses}</option>{campaignStatuses.map(value => <option key={value} value={value}>{texts.campaignStatuses[value]}</option>)}
      </select></div>
      <button className="button admin-primary" type="submit">{texts.apply}</button><a className="admin-text-button" href={base}>{texts.reset}</a>
    </form>
    <p className="inquiry-count">{texts.total} : {result.total}</p>
    {result.items.length ? <ul className="inquiry-list">
      {result.items.map(item => {
        const subject = item.subjects[locale] || item.subjects[locale === "fr" ? "en" : "fr"] || t.noSubject;
        return <li key={item.id}>
          <article className="inquiry-row campaign-row">
            <div className="inquiry-person">
              <h2><a href={`${base}/${item.id}`}>{item.name || t.untitled}</a></h2>
              <p>{t.subject} : {subject}</p>
            </div>
            <div className="inquiry-meta">
              <p>{when(item)}</p>
              <p>{item.languages.map(language => texts.languages[language]).join(" · ") || "—"}
                {item.launched_at && <> · {t.sent.replace("{sent}", String(item.stats.sent)).replace("{total}", String(total(item)))}</>}</p>
            </div>
            <span className={`status-chip campaign-${item.status}`}>{texts.campaignStatuses[item.status]}</span>
            <a className="inquiry-open" href={`${base}/${item.id}`} aria-label={`${t.open} : ${item.name || t.untitled}`}>→</a>
          </article>
        </li>;
      })}
    </ul> : <section className="admin-panel"><h2>{t.emptyTitle}</h2><p>{t.emptyText}</p></section>}
    <nav className="inquiry-pagination" aria-label={texts.page}>
      {result.page > 1 && <a className="admin-text-button" href={pageHref(result.page - 1)}>{texts.previous}</a>}
      <span>{texts.page} {result.page} / {pages}</span>
      {result.page < pages && <a className="admin-text-button" href={pageHref(result.page + 1)}>{texts.next}</a>}
    </nav>
  </AdminWorkspace>;
}
