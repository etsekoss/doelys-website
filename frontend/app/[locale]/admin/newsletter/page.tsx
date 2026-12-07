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
import { AdminWorkspace } from "@/components/admin/workspace";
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
  return <AdminWorkspace locale={locale} session={session} active="subscribers">
    <div className="admin-heading"><p className="admin-eyebrow">{texts.group}</p><h1 className="section-title">{texts.subscribers}</h1><p className="admin-hint">{t.description}</p></div>
    {notice && <p className="admin-notice" role="status">{notice}</p>}
    <section aria-label={t.counts}>
      <dl className="newsletter-counts">
        <div><dt>{t.activeFr}</dt><dd>{counts.active_fr}</dd></div>
        <div><dt>{t.activeEn}</dt><dd>{counts.active_en}</dd></div>
        {(["pending", "unsubscribed", "suppressed"] as const).map(key => <div key={key}><dt>{texts.subscriberStatuses[key]}</dt><dd>{counts[key]}</dd></div>)}
      </dl>
    </section>
    <form className="inquiry-filters" method="get" action={base} aria-label={texts.filters}>
      <div><label htmlFor="subscriber-query">{texts.search}</label>
        <input id="subscriber-query" name="query" type="search" defaultValue={query} maxLength={200} autoComplete="off" /></div>
      <div><label htmlFor="subscriber-status">{texts.status}</label><select id="subscriber-status" name="status" defaultValue={status}>
        <option value="">{texts.allStatuses}</option>{subscriberStatuses.map(value => <option key={value} value={value}>{texts.subscriberStatuses[value]}</option>)}
      </select></div>
      <div><label htmlFor="subscriber-language">{texts.language}</label><select id="subscriber-language" name="language" defaultValue={language}>
        <option value="">{texts.allLanguages}</option>{(["fr", "en"] as const).map(value => <option key={value} value={value}>{texts.languages[value]}</option>)}
      </select></div>
      <button className="button admin-primary" type="submit">{texts.apply}</button><a className="admin-text-button" href={base}>{texts.reset}</a>
    </form>
    <p className="inquiry-count">{texts.total} : {result.total}</p>
    {result.items.length ? <div className="newsletter-table-wrap" role="region" aria-label={texts.subscribers} tabIndex={0}><table className="newsletter-table">
      <thead><tr>
        <th scope="col">{t.email}</th><th scope="col">{texts.language}</th><th scope="col">{texts.status}</th>
        <th scope="col">{t.consent}</th><th scope="col">{t.confirmed}</th><th scope="col">{t.actions}</th>
      </tr></thead>
      <tbody>{result.items.map(item => <tr key={item.id}>
        <th scope="row">{item.email}</th>
        <td>{texts.languages[item.locale]}</td>
        <td><span className={`status-chip subscriber-${item.status}`}>{texts.subscriberStatuses[item.status]}</span>
          {item.suppression_reason && <span className="admin-hint"> ({t.reasons[item.suppression_reason]})</span>}</td>
        <td><time dateTime={item.consent_at}>{adminDateTime(locale, item.consent_at)}</time>
          <span className="admin-hint"> · {t.consentVersion.replace("{version}", item.consent_version)}</span></td>
        <td>{item.confirmed_at ? <time dateTime={item.confirmed_at}>{adminDateTime(locale, item.confirmed_at)}</time> : "—"}</td>
        <td><SubscriberActions locale={locale} csrf={csrf} subscriber={item} canErase={canErase} texts={texts} dialogTexts={dialogTexts} /></td>
      </tr>)}</tbody>
    </table></div> : <section className="admin-panel"><h2>{t.emptyTitle}</h2><p>{t.emptyText}</p></section>}
    <nav className="inquiry-pagination" aria-label={texts.page}>
      {result.page > 1 && <a className="admin-text-button" href={pageHref(result.page - 1)}>{texts.previous}</a>}
      <span>{texts.page} {result.page} / {pages}</span>
      {result.page < pages && <a className="admin-text-button" href={pageHref(result.page + 1)}>{texts.next}</a>}
    </nav>
  </AdminWorkspace>;
}
