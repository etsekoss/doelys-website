import { NextResponse } from "next/server";
import { isLocale } from "@/lib/locales";
import { siteUrl } from "@/lib/site";
import { adminRequest, AdminApiError } from "@/lib/admin-api";
import { getInquirySession, isInquiryId, isInquiryStatus } from "@/lib/admin-inquiries";
import { sameAdminOrigin, validAdminCsrf } from "@/lib/admin-security";
import { readAdminForm } from "@/lib/admin-form";

export async function POST(request: Request, { params }: RouteContext<"/[locale]/admin/inquiries/[id]/status">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !isInquiryId(id)) return new Response(null, { status: 404 });
  if (!(await sameAdminOrigin())) return new Response(null, { status: 403 });
  const form = await readAdminForm(request);
  if (form instanceof Response) return form;
  const base = `/${locale}/admin/inquiries/${id}`;
  let notice = "saved";
  try {
    const csrf = form.get("csrf") ?? "", status = form.get("status") ?? "", expected = form.get("expected_status") ?? "";
    if (!(await validAdminCsrf(csrf))) throw new AdminApiError(403);
    if (!(await getInquirySession())) throw new AdminApiError(401);
    if (!isInquiryStatus(status) || !isInquiryStatus(expected)) throw new AdminApiError(422);
    await adminRequest(`/inquiries/${id}/status`, { method: "PATCH", csrf, body: { status, expected_status: expected } });
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401)
      return NextResponse.redirect(new URL(`/${locale}/admin/login`, siteUrl), 303);
    const messages: Record<number, string> = { 403: "forbidden", 404: "notFound", 409: "conflict", 422: "invalid" };
    notice = error instanceof AdminApiError ? messages[error.status] ?? "failure" : "failure";
  }
  return NextResponse.redirect(new URL(`${base}?notice=${notice}`, siteUrl), 303);
}
