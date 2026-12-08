import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { inquiriesEn } from "@/content/inquiries-en";
import { inquiriesFr } from "@/content/inquiries-fr";
import { InquiryError } from "@/components/admin/inquiry-error";
import { AdminPageHeader } from "@/components/admin/ui";
import { InquiryStatusForm } from "@/components/admin/inquiry-status-form";
import { adminCookiePolicy, AdminApiError } from "@/lib/admin-api";
import { adminDate, getInquirySession, readInquiry, type InquiryDetail } from "@/lib/admin-inquiries";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? inquiriesFr : inquiriesEn).detailTitle };
}

export default async function InquiryDetailPage({ params, searchParams }: PageProps<"/[locale]/admin/inquiries/[id]">) {
  const { locale } = await getContent();
  const { id } = await params;
  const texts = locale === "fr" ? inquiriesFr : inquiriesEn;
  const base = `/${locale}/admin/inquiries`;
  let session, inquiry: InquiryDetail;
  try {
    session = await getInquirySession();
    if (session) inquiry = await readInquiry(id);
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    // A missing or deleted inquiry answers with a real 404 status.
    if (error instanceof AdminApiError && error.status === 404) notFound();
    return <InquiryError error={error} texts={texts} adminTexts={locale === "fr" ? adminFr : adminEn} href={`/${locale}/admin`} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const data = inquiry!;
  const { notice } = await searchParams;
  const notices = { saved: texts.saved, conflict: texts.conflict, failure: texts.failure, forbidden: texts.forbidden, invalid: texts.invalid, notFound: texts.notFoundText };
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  return <>
    <AdminPageHeader title={texts.detailTitle} back={{ href: base, label: texts.back }}>
      <p className="admin-page-meta"><span className={`status-chip inquiry-${data.status}`}>{texts.statuses[data.status]}</span>
        <time dateTime={data.created_at}>{adminDate(locale, data.created_at)}</time></p>
    </AdminPageHeader>
    {typeof notice === "string" && Object.hasOwn(notices, notice) && <p className="admin-notice" role={notice === "saved" ? "status" : "alert"}>{notices[notice as keyof typeof notices]}</p>}
    <div className="inquiry-detail-layout">
      <section className="admin-panel" aria-labelledby="inquiry-person-title">
        <h2 id="inquiry-person-title">{data.name}</h2>
        <dl className="admin-details">
          <div><dt>{texts.email}</dt><dd>{data.email}</dd></div>
          <div><dt>{texts.date}</dt><dd><time dateTime={data.created_at}>{adminDate(locale, data.created_at)}</time></dd></div>
          <div><dt>{texts.kind}</dt><dd>{texts.kinds[data.kind]}</dd></div>
          <div><dt>{texts.locale}</dt><dd>{texts.languages[data.locale]}</dd></div>
          <div><dt>{texts.reference}</dt><dd className="inquiry-reference">{data.id}</dd></div>
        </dl>
      </section>
      <section className="admin-panel" aria-labelledby="inquiry-treatment-title"><h2 id="inquiry-treatment-title">{texts.treatment}</h2>
        <InquiryStatusForm key={data.status} locale={locale} id={data.id} status={data.status} csrf={csrf} texts={texts} />
      </section>
      <section className="admin-panel inquiry-message" aria-labelledby="inquiry-message-title"><h2 id="inquiry-message-title">{texts.message}</h2><p>{data.message}</p></section>
    </div>
  </>;
}
