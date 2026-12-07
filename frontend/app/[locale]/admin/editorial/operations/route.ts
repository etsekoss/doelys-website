import { NextResponse } from "next/server";
import { AdminApiError } from "@/lib/admin-api";
import { readBoundedBody } from "@/lib/admin-form";
import { sameAdminOrigin, validAdminCsrf } from "@/lib/admin-security";
import { editorialRequest, getEditorialSession } from "@/lib/editorial-api";
import { editorialId, type EditorialAuthor, type EditorialCategory, type EditorialMedia, type PublicationInfo } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";

const JSON_LIMIT = 600 * 1024, UPLOAD_LIMIT = 5 * 1024 * 1024 + 16 * 1024;
type Body = Record<string, unknown>;
const string = (value: unknown, maximum = 2000) => typeof value === "string" && value.length <= maximum ? value : "";
const revision = (value: unknown) => {
  if (!Number.isInteger(value) || (value as number) < 0) throw new AdminApiError(422);
  return value as number;
};
const failure = (status: number, detail: AdminApiError["detail"] = {}) =>
  NextResponse.json({ ok: false, status, code: detail.code, fields: detail.fields ?? [] }, { status, headers: { "Cache-Control": "no-store" } });
const success = (data: Body) => NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": "no-store" } });

/** JSON operations of the writing workspace. Same origin, CSRF token and session are checked on every call. */
export async function POST(request: Request, { params }: RouteContext<"/[locale]/admin/editorial/operations">) {
  const { locale } = await params;
  if (!isLocale(locale)) return failure(404);
  if (!(await sameAdminOrigin())) return failure(403);
  if (!(await validAdminCsrf(request.headers.get("x-csrf-token") ?? ""))) return failure(403);
  try {
    const session = await getEditorialSession();
    if (!session) return failure(401);
    const csrf = request.headers.get("x-csrf-token")!;
    const type = request.headers.get("content-type") ?? "";
    if (type.startsWith("multipart/form-data")) {
      if (!session.user.permissions.includes("media")) return failure(403);
      const bytes = await readBoundedBody(request, UPLOAD_LIMIT);
      if (bytes instanceof Response) return failure(bytes.status);
      let form: FormData;
      try { form = await new Request("http://local.invalid", { method: "POST", headers: { "Content-Type": type }, body: bytes }).formData(); }
      catch { return failure(400); }
      const file = form.get("file");
      if (form.get("action") !== "upload" || !(file instanceof File) || file.size > 5 * 1024 * 1024) return failure(422);
      const upload = new FormData();
      upload.set("file", file);
      upload.set("label", string(form.get("label"), 120) || file.name.slice(0, 120) || "image");
      return success({ media: await editorialRequest<EditorialMedia>("/media", { method: "POST", csrf, body: upload }) });
    }
    if (!type.startsWith("application/json")) return failure(415);
    const bytes = await readBoundedBody(request, JSON_LIMIT);
    if (bytes instanceof Response) return failure(bytes.status);
    let body: Body;
    try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return failure(400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return failure(400);
    const action = string(body.action, 30), id = string(body.id, 36), language = string(body.language, 2);
    if (id && !editorialId(id)) return failure(422);
    const publication = (path = "", method: "GET" | "POST" | "PUT" | "DELETE" = "POST", payload?: unknown) =>
      editorialRequest<PublicationInfo>(`/publications/${id}${path}`, { method, csrf, body: payload });
    const translation = () => {
      if (!id || !isLocale(language)) throw new AdminApiError(422);
      return `/${language}`;
    };
    switch (action) {
      case "read": return success({ publication: await publication("", "GET") });
      case "save": return success({ publication: await publication(translation(), "PUT", { expected_revision: revision(body.revision), draft: body.draft }) });
      case "publish":
        if (body.approved !== true) return failure(422, { fields: [{ field: "approved", code: "required" }] });
        return success({ publication: await publication(`${translation()}/publish`, "POST",
          { expected_revision: revision(body.revision), approved: true, featured: body.featured === true }) });
      case "withdraw":
        if (body.confirmed !== true) return failure(422);
        return success({ publication: await publication(`${translation()}/withdraw`, "POST", { expected_revision: revision(body.revision) }) });
      case "feature": return success({ publication: await publication(`${translation()}/feature`, "POST", { featured: body.featured === true }) });
      case "archive": case "restore":
        if (!id) return failure(422);
        return success({ publication: await publication(`/${action}`) });
      case "delete":
        // Reserved to administrators; the API enforces the same permission.
        if (!session.user.permissions.includes("publication_deletion")) return failure(403);
        if (!id || body.confirmed !== true) return failure(422);
        await publication("", "DELETE");
        return success({});
      case "author": {
        const author = await editorialRequest<EditorialAuthor>("/authors", { method: "POST", csrf, body: {
          name: string(body.name, 120), kind: body.kind === "organization" ? "organization" : "person",
          bio_fr: string(body.bio_fr, 1500), bio_en: string(body.bio_en, 1500), expected_revision: 0,
        } });
        return success({ author });
      }
      case "category": {
        const category = await editorialRequest<EditorialCategory>("/categories", { method: "POST", csrf, body: {
          name_fr: string(body.name_fr, 120), slug_fr: string(body.slug_fr, 100), name_en: string(body.name_en, 120),
          slug_en: string(body.slug_en, 100) || null, expected_revision: 0,
        } });
        return success({ category });
      }
      default: return failure(422);
    }
  } catch (error) {
    return error instanceof AdminApiError ? failure(error.status, error.detail) : failure(500);
  }
}
