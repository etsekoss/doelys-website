import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { CreateCampaign } from "@/components/admin/newsletter/create-campaign";
import { AdminIcon } from "@/components/admin/shell/admin-icon";
import { AdminButtonLabel, AdminCount, AdminEmpty, AdminPageHeader, AdminPagination, AdminTable } from "@/components/admin/ui";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { NewsletterError } from "@/components/admin/newsletter/newsletter-error";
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
  const ui = (locale === "fr" ? adminFr : adminEn).ui;
  return <>
    <AdminPageHeader title={texts.campaigns} lead={t.description}
      actions={<CreateCampaign locale={locale} csrf={csrf} texts={texts} label={<AdminButtonLabel icon="plus">{t.create}</AdminButtonLabel>} />} />
    {params.notice === "deleted" && <p className="admin-notice" role="status">{t.deleted}</p>}
    <form className="admin-toolbar" method="get" action={base} aria-label={texts.filters}>
      <div className="admin-field"><label htmlFor="campaign-status">{texts.status}</label><select id="campaign-status" name="status" defaultValue={status}>
        <option value="">{texts.allStatuses}</option>{campaignStatuses.map(value => <option key={value} value={value}>{texts.campaignStatuses[value]}</option>)}
      </select></div>
      <div className="admin-toolbar-actions"><button className="button admin-secondary" type="submit">{texts.apply}</button><a className="admin-text-button" href={base}>{texts.reset}</a></div>
    </form>
    <AdminCount>{texts.total} : {result.total}</AdminCount>
    {result.items.length ? <AdminTable label={texts.campaigns}>
      <thead><tr>
        <th scope="col">{t.name}</th><th scope="col">{texts.status}</th><th scope="col">{t.date}</th>
        <th scope="col">{ui.languages}</th><th scope="col"><span className="visually-hidden">{ui.actions}</span></th>
      </tr></thead>
      <tbody>{result.items.map(item => {
        const subject = item.subjects[locale] || item.subjects[locale === "fr" ? "en" : "fr"] || t.noSubject;
        const name = item.name || t.untitled;
        return <tr key={item.id}>
          <td><div className="admin-cell-main"><a className="admin-cell-title" href={`${base}/${item.id}`}>{name}</a>
            <span className="admin-cell-sub">{t.subject} : {subject}</span></div></td>
          <td><span className={`status-chip campaign-${item.status}`}>{texts.campaignStatuses[item.status]}</span></td>
          <td><div className="admin-cell-main"><span>{when(item)}</span>
            {item.launched_at && <span className="admin-cell-sub">{t.sent.replace("{sent}", String(item.stats.sent)).replace("{total}", String(total(item)))}</span>}</div></td>
          <td className="admin-cell-muted">{item.languages.map(language => texts.languages[language]).join(" · ") || "—"}</td>
          <td className="admin-col-actions"><a className="admin-open" href={`${base}/${item.id}`} aria-label={`${t.open} : ${name}`}><AdminIcon name="arrowRight" /></a></td>
        </tr>;
      })}</tbody>
    </AdminTable> : <AdminEmpty icon="broadcast" title={t.emptyTitle} text={t.emptyText} />}
    <AdminPagination label={texts.page} position={`${texts.page} ${result.page} / ${pages}`}
      previous={result.page > 1 ? { href: pageHref(result.page - 1), label: texts.previous } : undefined}
      next={result.page < pages ? { href: pageHref(result.page + 1), label: texts.next } : undefined} />
  </>;
}
