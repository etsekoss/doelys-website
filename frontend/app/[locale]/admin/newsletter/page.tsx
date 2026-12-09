import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { editorialEn } from "@/content/editorial-en";
import { editorialFr } from "@/content/editorial-fr";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { NewsletterError } from "@/components/admin/newsletter/newsletter-error";
import { SubscriberActions } from "@/components/admin/newsletter/subscriber-actions";
import { AdminIcon } from "@/components/admin/shell/admin-icon";
import { AdminCount, AdminEmpty, AdminPageHeader, AdminPagination, AdminTable } from "@/components/admin/ui";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { isLocale } from "@/lib/locales";
import { getNewsletterSession, newsletterRequest } from "@/lib/newsletter-admin";
import { adminDateTime, subscriberStatuses, type SubscriberPage, type SubscriberStatus } from "@/lib/newsletter-types";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? newsletterFr : newsletterEn).admin.subscribers };
}

export default async function SubscribersPage({ searchParams }: PageProps<"/[locale]/admin/newsletter">) {
  const { locale } = await getContent();
  const texts = (locale === "fr" ? newsletterFr : newsletterEn).admin, t = texts.subscriberList;
  const base = `/${locale}/admin/newsletter`;
  const params = await searchParams;
  let session, data: SubscriberPage;
  let query = "", status = "", language = "";
  try {
    session = await getNewsletterSession();
    if (session) {
      const page = params.page ?? "1";
      query = typeof params.query === "string" ? params.query.trim().slice(0, 200) : "";
      status = typeof params.status === "string" ? params.status : "";
      language = typeof params.language === "string" ? params.language : "";
      if (typeof page !== "string" || !/^[1-9][0-9]{0,3}$/.test(page) ||
        (status && !subscriberStatuses.includes(status as SubscriberStatus)) || (language && !isLocale(language))) throw new AdminApiError(422);
      const request = new URLSearchParams({ page });
      if (query) request.set("query", query);
      if (status) request.set("status", status);
      if (language) request.set("locale", language);
      data = await newsletterRequest<SubscriberPage>("/subscribers", { query: request });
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
  const pageHref = (page: number) => `${base}?${new URLSearchParams({
    page: String(page), ...(query ? { query } : {}), ...(status ? { status } : {}), ...(language ? { language } : {}),
  })}`;
  if (result.page > pages) redirect(pageHref(pages));
  const notice = params.notice === "erased" ? t.erased : params.notice === "unsubscribed" ? t.unsubscribed : null;
  const counts = result.counts;
  const canErase = session.user.permissions.includes("newsletter_deletion");
  const dialogTexts = locale === "fr" ? editorialFr : editorialEn;
  const ui = (locale === "fr" ? adminFr : adminEn).ui;
  return <>
    <AdminPageHeader title={texts.subscribers} lead={t.description} />
    {notice && <p className="admin-notice" role="status">{notice}</p>}
    <section aria-label={t.counts}>
      <dl className="newsletter-counts">
        <div><dt>{t.activeFr}</dt><dd>{counts.active_fr}</dd></div>
        <div><dt>{t.activeEn}</dt><dd>{counts.active_en}</dd></div>
        {(["pending", "unsubscribed", "suppressed"] as const).map(key => <div key={key}><dt>{texts.subscriberStatuses[key]}</dt><dd>{counts[key]}</dd></div>)}
      </dl>
    </section>
    <form className="admin-toolbar" method="get" action={base} aria-label={texts.filters}>
      <div className="admin-field admin-toolbar-search"><label htmlFor="subscriber-query">{texts.search}</label>
        <span className="admin-search"><AdminIcon name="search" /><input id="subscriber-query" name="query" type="search" defaultValue={query} maxLength={200} autoComplete="off" /></span></div>
      <div className="admin-field"><label htmlFor="subscriber-status">{texts.status}</label><select id="subscriber-status" name="status" defaultValue={status}>
        <option value="">{texts.allStatuses}</option>{subscriberStatuses.map(value => <option key={value} value={value}>{texts.subscriberStatuses[value]}</option>)}
      </select></div>
      <div className="admin-field"><label htmlFor="subscriber-language">{texts.language}</label><select id="subscriber-language" name="language" defaultValue={language}>
        <option value="">{texts.allLanguages}</option>{(["fr", "en"] as const).map(value => <option key={value} value={value}>{texts.languages[value]}</option>)}
      </select></div>
      <div className="admin-toolbar-actions"><button className="button admin-secondary" type="submit">{texts.apply}</button><a className="admin-text-button" href={base}>{texts.reset}</a></div>
    </form>
    <AdminCount>{texts.total} : {result.total}</AdminCount>
    {result.items.length ? <AdminTable label={texts.subscribers}>
      <thead><tr>
        <th scope="col">{t.email}</th><th scope="col">{texts.language}</th><th scope="col">{texts.status}</th>
        <th scope="col">{t.consent}</th><th scope="col">{t.confirmed}</th><th scope="col"><span className="visually-hidden">{t.actions}</span></th>
      </tr></thead>
      <tbody>{result.items.map(item => <tr key={item.id}>
        <th scope="row"><span className="admin-cell-title">{item.email}</span></th>
        <td>{texts.languages[item.locale]}</td>
        <td><span className={`status-chip subscriber-${item.status}`}>{texts.subscriberStatuses[item.status]}</span>
          {item.suppression_reason && <span className="admin-cell-sub"> ({t.reasons[item.suppression_reason]})</span>}</td>
        <td><div className="admin-cell-main"><time dateTime={item.consent_at}>{adminDateTime(locale, item.consent_at)}</time>
          <span className="admin-cell-sub">{t.consentVersion.replace("{version}", item.consent_version)}</span></div></td>
        <td className="admin-cell-muted">{item.confirmed_at ? <time dateTime={item.confirmed_at}>{adminDateTime(locale, item.confirmed_at)}</time> : "—"}</td>
        <td className="admin-col-actions"><SubscriberActions locale={locale} csrf={csrf} subscriber={item} canErase={canErase} texts={texts} dialogTexts={dialogTexts}
          menuLabel={ui.rowActions.replace("{name}", item.email)} /></td>
      </tr>)}</tbody>
    </AdminTable> : <AdminEmpty icon="users" title={t.emptyTitle} text={t.emptyText} />}
    <AdminPagination label={texts.page} position={`${texts.page} ${result.page} / ${pages}`}
      previous={result.page > 1 ? { href: pageHref(result.page - 1), label: texts.previous } : undefined}
      next={result.page < pages ? { href: pageHref(result.page + 1), label: texts.next } : undefined} />
  </>;
}
