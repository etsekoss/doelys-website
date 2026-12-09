import { NextResponse } from "next/server";
import { AdminApiError } from "@/lib/admin-api";
import { readBoundedBody } from "@/lib/admin-form";
import { sameAdminOrigin, validAdminCsrf } from "@/lib/admin-security";
import { editorialId } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";
import { getNewsletterSession, newsletterRequest } from "@/lib/newsletter-admin";
import type { Audience, Campaign, EmailPreview, Subscriber } from "@/lib/newsletter-types";

const JSON_LIMIT = 600 * 1024;
type Body = Record<string, unknown>;
const string = (value: unknown, maximum = 2000) => typeof value === "string" && value.length <= maximum ? value : "";
const revision = (value: unknown) => {
  if (!Number.isInteger(value) || (value as number) < 0) throw new AdminApiError(422);
  return value as number;
};
const failure = (status: number, detail: AdminApiError["detail"] = {}) =>
  NextResponse.json({ ok: false, status, code: detail.code, fields: detail.fields ?? [] }, { status, headers: { "Cache-Control": "no-store" } });
const success = (data: Body) => NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": "no-store" } });
const version = (value: unknown) => {
  const item = (value && typeof value === "object" ? value : {}) as Body;
  return { enabled: item.enabled === true, content: item.content };
};

/** JSON operations of the newsletter pages. Same origin, CSRF token and session are checked on every call. */
export async function POST(request: Request, { params }: RouteContext<"/[locale]/admin/newsletter/operations">) {
  const { locale } = await params;
  if (!isLocale(locale)) return failure(404);
  if (!(await sameAdminOrigin())) return failure(403);
  const csrf = request.headers.get("x-csrf-token") ?? "";
  if (!(await validAdminCsrf(csrf))) return failure(403);
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return failure(415);
  try {
    const session = await getNewsletterSession();
    if (!session) return failure(401);
    const bytes = await readBoundedBody(request, JSON_LIMIT);
    if (bytes instanceof Response) return failure(bytes.status);
    let body: Body;
    try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return failure(400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return failure(400);
    const action = string(body.action, 30), id = string(body.id, 36), language = string(body.language, 2);
    if (id && !editorialId(id)) return failure(422);
    const needId = () => { if (!id) throw new AdminApiError(422); return id; };
    const campaign = (path = "", method: "GET" | "POST" | "PUT" | "DELETE" = "POST", payload?: unknown) =>
      newsletterRequest<Campaign>(`/campaigns/${needId()}${path}`, { method, csrf, body: payload });
    switch (action) {
      case "create": return success({ campaign: await newsletterRequest<Campaign>("/campaigns", { method: "POST", csrf }) });
      case "read": return success({ campaign: await campaign("", "GET") });
      case "save": return success({ campaign: await campaign("", "PUT", {
        expected_revision: revision(body.revision), name: string(body.name, 120), fr: version(body.fr), en: version(body.en),
      }) });
      case "preview": {
        if (!isLocale(language)) return failure(422);
        const query = new URLSearchParams({ media: `/${locale}/admin/newsletter/media` });
        return success({ preview: await newsletterRequest<EmailPreview>(`/campaigns/${needId()}/preview/${language}?${query}`) });
      }
      case "test":
        if (!isLocale(language)) return failure(422);
        await newsletterRequest(`/campaigns/${needId()}/test`, { method: "POST", csrf, body: { locale: language, address: string(body.address, 254) } });
        return success({});
      case "schedule": {
        if (body.confirmed !== true) return failure(422, { fields: [{ field: "confirmed", code: "required" }] });
        const at = body.at === null ? null : string(body.at, 40);
        if (at !== null && Number.isNaN(Date.parse(at))) return failure(422, { fields: [{ field: "scheduled_at", code: "invalid" }] });
        return success({ campaign: await campaign("/schedule", "POST", { expected_revision: revision(body.revision), confirmed: true, at }) });
      }
      case "unschedule": case "pause": case "resume": case "cancel":
        if (action === "cancel" && body.confirmed !== true) return failure(422);
        return success({ campaign: await campaign(`/${action}`, "POST", { expected_revision: revision(body.revision) }) });
      case "delete":
        // Reserved to administrators; the API enforces the same permission.
        if (!session.user.permissions.includes("newsletter_deletion")) return failure(403);
        if (body.confirmed !== true) return failure(422);
        await campaign("", "DELETE");
        return success({});
      case "audience": return success({ audience: await newsletterRequest<Audience>("/audience") });
      case "unsubscribe":
        return success({ subscriber: await newsletterRequest<Subscriber>(`/subscribers/${needId()}/unsubscribe`, { method: "POST", csrf }) });
      case "erase":
        if (!session.user.permissions.includes("newsletter_deletion")) return failure(403);
        if (body.confirmed !== true) return failure(422);
        await newsletterRequest(`/subscribers/${needId()}`, { method: "DELETE", csrf });
        return success({});
      default: return failure(422);
    }
  } catch (error) {
    return error instanceof AdminApiError ? failure(error.status, error.detail) : failure(500);
  }
}
