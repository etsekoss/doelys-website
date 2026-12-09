import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { inquiriesEn } from "@/content/inquiries-en";
import { inquiriesFr } from "@/content/inquiries-fr";
import { InquiryError } from "@/components/admin/inquiry-error";
import { AdminIcon } from "@/components/admin/shell/admin-icon";
import { AdminCount, AdminEmpty, AdminPageHeader, AdminPagination, AdminTable } from "@/components/admin/ui";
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
  const ui = (locale === "fr" ? adminFr : adminEn).ui;
  return <>
    <AdminPageHeader title={texts.title} lead={texts.description} />
    <form className="admin-toolbar" method="get" action={base} aria-label={texts.filters}>
      <div className="admin-field"><label htmlFor="status-filter">{texts.status}</label><select id="status-filter" name="status" defaultValue={status}>
        <option value="">{texts.allStatuses}</option>{inquiryStatuses.map(value => <option key={value} value={value}>{texts.statuses[value]}</option>)}
      </select></div>
      <div className="admin-field"><label htmlFor="kind-filter">{texts.kind}</label><select id="kind-filter" name="kind" defaultValue={kind}>
        <option value="">{texts.allKinds}</option>{inquiryKinds.map(value => <option key={value} value={value}>{texts.kinds[value]}</option>)}
      </select></div>
      <div className="admin-toolbar-actions"><button className="button admin-secondary" type="submit">{texts.apply}</button><a className="admin-text-button" href={base}>{texts.reset}</a></div>
    </form>
    <AdminCount>{texts.total} : {data.total}</AdminCount>
    {data.items.length ? <AdminTable label={texts.title}>
      <thead><tr>
        <th scope="col">{texts.name}</th><th scope="col">{texts.date}</th><th scope="col">{texts.kind}</th>
        <th scope="col">{ui.language}</th><th scope="col">{texts.status}</th><th scope="col"><span className="visually-hidden">{ui.actions}</span></th>
      </tr></thead>
      <tbody>{data.items.map(item => <tr key={item.id}>
        <td><div className="admin-cell-main"><a className="admin-cell-title" href={`${base}/${item.id}`}>{item.name}</a><span className="admin-cell-sub">{item.email}</span></div></td>
        <td><time dateTime={item.created_at}>{adminDate(locale, item.created_at)}</time></td>
        <td>{texts.kinds[item.kind]}</td>
        <td>{texts.languages[item.locale]}</td>
        <td><span className={`status-chip inquiry-${item.status}`}>{texts.statuses[item.status]}</span></td>
        <td className="admin-col-actions"><a className="admin-open" href={`${base}/${item.id}`} aria-label={`${texts.details} : ${item.name}`}><AdminIcon name="arrowRight" /></a></td>
      </tr>)}</tbody>
    </AdminTable> : <AdminEmpty title={texts.emptyTitle} text={texts.emptyText} />}
    <AdminPagination label={texts.page} position={`${texts.page} ${data.page} / ${pages}`}
      previous={data.page > 1 ? { href: pageHref(data.page - 1), label: texts.previous } : undefined}
      next={data.page < pages ? { href: pageHref(data.page + 1), label: texts.next } : undefined} />
  </>;
}
