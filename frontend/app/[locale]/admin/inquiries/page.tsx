import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { inquiriesEn } from "@/content/inquiries-en";
import { inquiriesFr } from "@/content/inquiries-fr";
import { AdminWorkspace } from "@/components/admin/workspace";
import { InquiryError } from "@/components/admin/inquiry-error";
import { adminRequest, AdminApiError } from "@/lib/admin-api";
import { adminDate, getInquirySession, inquiryKinds, inquiryStatuses, type InquiryPage } from "@/lib/admin-inquiries";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? inquiriesFr : inquiriesEn).title };
}

export default async function InquiriesPage({ searchParams }: PageProps<"/[locale]/admin/inquiries">) {
  const { locale } = await getContent();
  const texts = locale === "fr" ? inquiriesFr : inquiriesEn;
  const base = `/${locale}/admin/inquiries`;
  let session, result: InquiryPage;
  let status = "", kind = "";
  try {
    session = await getInquirySession();
    if (session) {
      const params = await searchParams;
      const page = params.page ?? "1";
      if (typeof page !== "string" || !/^[1-9][0-9]{0,6}$/.test(page) || Number(page) > 1_000_000 ||
        (params.status && (typeof params.status !== "string" || !inquiryStatuses.includes(params.status as typeof inquiryStatuses[number]))) ||
        (params.kind && (typeof params.kind !== "string" || !inquiryKinds.includes(params.kind as typeof inquiryKinds[number])))) throw new AdminApiError(422);
      status = String(params.status ?? ""); kind = String(params.kind ?? "");
      const query = new URLSearchParams({ page, page_size: "20" });
      if (status) query.set("status", status);
      if (kind) query.set("kind", kind);
      result = await adminRequest<InquiryPage>("/inquiries", { query });
    }
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    return <InquiryError error={error} texts={texts} adminTexts={locale === "fr" ? adminFr : adminEn} href={error instanceof AdminApiError && error.status === 422 ? base : `/${locale}/admin`} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const data = result!;
  const pages = Math.max(1, Math.ceil(data.total / data.page_size));
  const pageHref = (page: number) => `${base}?${new URLSearchParams({ page: String(page), ...(status ? { status } : {}), ...(kind ? { kind } : {}) })}`;
  if (data.page > pages) redirect(pageHref(pages));
  return <AdminWorkspace locale={locale} session={session} active="inquiries">
    <div className="admin-heading"><p className="admin-eyebrow">{texts.management}</p><h1 className="section-title">{texts.title}</h1><p className="admin-hint">{texts.description}</p></div>
    <form className="inquiry-filters" method="get" action={base} aria-label={texts.filters}>
      <div><label htmlFor="status-filter">{texts.status}</label><select id="status-filter" name="status" defaultValue={status}>
        <option value="">{texts.allStatuses}</option>{inquiryStatuses.map(value => <option key={value} value={value}>{texts.statuses[value]}</option>)}
      </select></div>
      <div><label htmlFor="kind-filter">{texts.kind}</label><select id="kind-filter" name="kind" defaultValue={kind}>
        <option value="">{texts.allKinds}</option>{inquiryKinds.map(value => <option key={value} value={value}>{texts.kinds[value]}</option>)}
      </select></div>
      <button className="button admin-primary" type="submit">{texts.apply}</button><a className="admin-text-button" href={base}>{texts.reset}</a>
    </form>
    <p className="inquiry-count">{texts.total} : {data.total}</p>
    {data.items.length ? <ul className="inquiry-list">
      {data.items.map(item => <li key={item.id}>
        <article className="inquiry-row">
          <div className="inquiry-person"><h2><a href={`${base}/${item.id}`}>{item.name}</a></h2><p>{item.email}</p></div>
          <div className="inquiry-meta"><time dateTime={item.created_at}>{adminDate(locale, item.created_at)}</time><p>{texts.kinds[item.kind]} · {texts.languages[item.locale]}</p></div>
          <span className="inquiry-status" data-status={item.status}>{texts.statuses[item.status]}</span>
          <a className="inquiry-open" href={`${base}/${item.id}`} aria-label={`${texts.details} : ${item.name}`}>→</a>
        </article>
      </li>)}
    </ul> : <section className="admin-panel"><h2>{texts.emptyTitle}</h2><p>{texts.emptyText}</p></section>}
    <nav className="inquiry-pagination" aria-label={texts.page}>
      {data.page > 1 && <a className="admin-text-button" href={pageHref(data.page - 1)}>{texts.previous}</a>}
      <span>{texts.page} {data.page} / {pages}</span>
      {data.page < pages && <a className="admin-text-button" href={pageHref(data.page + 1)}>{texts.next}</a>}
    </nav>
  </AdminWorkspace>;
}
