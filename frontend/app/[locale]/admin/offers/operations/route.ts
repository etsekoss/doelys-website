import { NextResponse } from "next/server";
import { AdminApiError } from "@/lib/admin-api";
import { readBoundedBody } from "@/lib/admin-form";
import { sameAdminOrigin, validAdminCsrf } from "@/lib/admin-security";
import { careersRequest, getCareersSession } from "@/lib/careers-api";
import { editorialId } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";

const failure = (status: number, detail: AdminApiError["detail"] = {}) => NextResponse.json({ ok: false, status, code: detail.code, fields: detail.fields ?? [] }, { status, headers: { "Cache-Control": "no-store" } });
const success = (data: object) => NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request, { params }: RouteContext<"/[locale]/admin/offers/operations">) {
  const { locale } = await params;
  if (!isLocale(locale)) return failure(404);
  if (!(await sameAdminOrigin())) return failure(403);
  const csrf = request.headers.get("x-csrf-token") ?? "";
  if (!(await validAdminCsrf(csrf))) return failure(403);
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) return failure(415);
  try {
    const session = await getCareersSession();
    if (!session) return failure(401);
    const bytes = await readBoundedBody(request, 600 * 1024);
    if (bytes instanceof Response) return failure(bytes.status);
    let body: Record<string, unknown>;
    try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return failure(400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return failure(400);
    const action = body.action, id = body.id, language = body.language;
    const offerPath = () => { if (!editorialId(id)) throw new AdminApiError(422); return `/offers/${id}`; };
    const revision = () => { if (!Number.isSafeInteger(body.revision) || (body.revision as number) < 1) throw new AdminApiError(422); return body.revision as number; };
    const lang = () => { if (!isLocale(language)) throw new AdminApiError(422); return language; };
    const change = (path: string, method: "POST" | "PUT" | "DELETE", data: object) => careersRequest(path, { method, csrf, body: data });
    switch (action) {
      case "create": return success({ offer: await change("/offers", "POST", { locale }) });
      case "save": return success({ offer: await change(`${offerPath()}/${lang()}`, "PUT", { expected_revision: revision(), draft: body.draft }) });
      case "publish":
        if (body.approved !== true) return failure(422);
        return success({ offer: await change(`${offerPath()}/${lang()}/publish`, "POST", { expected_revision: revision(), approved: true }) });
      case "close": case "archive": case "restore": case "delete": {
        if (action === "delete" && !session.user.permissions.includes("career_deletion")) return failure(403);
        if (body.confirmed !== true) return failure(422);
        const result = await change(offerPath() + (action === "delete" ? "" : `/${action}`), action === "delete" ? "DELETE" : "POST", { expected_revision: revision(), confirmed: true });
        return success(action === "delete" ? {} : { offer: result });
      }
      case "settings":
        if (typeof body.enabled !== "boolean") return failure(422);
        return success({ settings: await change("/settings", "PUT", { expected_revision: revision(), spontaneous_enabled: body.enabled }) });
      default: return failure(422);
    }
  } catch (error) { return error instanceof AdminApiError ? failure(error.status, error.detail) : failure(500); }
}
