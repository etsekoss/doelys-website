import "server-only";
import { adminRequest, AdminApiError, getAdminSession } from "./admin-api";
import type { Locale } from "./locales";

export const inquiryStatuses = ["new", "in_progress", "closed"] as const;
export const inquiryKinds = ["contact", "quote"] as const;
export type InquiryStatus = typeof inquiryStatuses[number];
export type InquirySummary = {
  id: string; kind: typeof inquiryKinds[number]; status: InquiryStatus; locale: Locale;
  name: string; email: string; created_at: string;
};
export type InquiryDetail = InquirySummary & { message: string };
export type InquiryPage = { items: InquirySummary[]; total: number; page: number; page_size: number };
export const isInquiryId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export const isInquiryStatus = (value: string): value is InquiryStatus => inquiryStatuses.includes(value as InquiryStatus);

export async function getInquirySession() {
  const session = await getAdminSession();
  if (session && !session.user.permissions.includes("inquiries")) throw new AdminApiError(403);
  return session;
}

export function readInquiry(id: string) {
  if (!isInquiryId(id)) throw new AdminApiError(404);
  return adminRequest<InquiryDetail>(`/inquiries/${id}`);
}

export const adminDate = (locale: Locale, value: string) => new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris",
}).format(new Date(value));
