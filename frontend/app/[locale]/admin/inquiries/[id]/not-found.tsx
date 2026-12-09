import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { inquiriesEn } from "@/content/inquiries-en";
import { inquiriesFr } from "@/content/inquiries-fr";
import { InquiryError } from "@/components/admin/inquiry-error";
import { AdminApiError } from "@/lib/admin-api";

/** Missing or deleted inquiry: rendered with a 404 status. */
export default async function InquiryNotFound() {
  const { locale } = await getContent();
  return <InquiryError error={new AdminApiError(404)} texts={locale === "fr" ? inquiriesFr : inquiriesEn}
    adminTexts={locale === "fr" ? adminFr : adminEn} href={`/${locale}/admin`} />;
}
