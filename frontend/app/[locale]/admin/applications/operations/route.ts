import { NextResponse } from "next/server";
import { AdminApiError } from "@/lib/admin-api";
import { readBoundedBody } from "@/lib/admin-form";
import { sameAdminOrigin, validAdminCsrf } from "@/lib/admin-security";
import { getCareersSession, careersRequest } from "@/lib/careers-api";
import { editorialId } from "@/lib/editorial-types";
import { applicationStatuses } from "@/lib/recruitment-types";
import { isLocale } from "@/lib/locales";

const fail = (status: number, detail: AdminApiError["detail"] = {}) => NextResponse.json({ ok: false, code: detail.code, fields: detail.fields ?? [] }, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request, { params }: RouteContext<"/[locale]/admin/applications/operations">) {
  if (!isLocale((await params).locale)) return fail(404);
  if (!(await sameAdminOrigin())) return fail(403);
  const csrf = request.headers.get("x-csrf-token") ?? "";
  if (!(await validAdminCsrf(csrf))) return fail(403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(415);
  try {
    const session = await getCareersSession();
    if (!session) return fail(401);
    const bytes = await readBoundedBody(request, 24 * 1024);
    if (bytes instanceof Response) return fail(bytes.status);
    let data;
    try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { return fail(400); }
    if (!data || !editorialId(data.id) || !Number.isSafeInteger(data.revision) || data.revision < 1) return fail(422);
    const path = `/applications/${data.id}`, expected_revision = data.revision;
    let application;
    if (data.action === "status" && applicationStatuses.includes(data.status)) application = await careersRequest(`${path}/status`, { method: "PUT", csrf, body: { expected_revision, status: data.status } });
    else if (data.action === "note" && typeof data.text === "string" && data.text.trim().length && data.text.length <= 4000) application = await careersRequest(`${path}/notes`, { method: "POST", csrf, body: { expected_revision, text: data.text } });
    else if (data.action === "erase") {
      if (!session.user.permissions.includes("application_deletion")) return fail(403);
      if (data.confirmed !== true) return fail(422);
      await careersRequest(path, { method: "DELETE", csrf, body: { expected_revision, confirmed: true } });
    } else return fail(422, { fields: data.action === "note" ? [{ field: "text", code: "invalid" }] : [] });
    return NextResponse.json({ ok: true, application }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return error instanceof AdminApiError ? fail(error.status, error.detail) : fail(503); }
}
