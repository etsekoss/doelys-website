import { NextResponse } from "next/server";
import { AdminApiError } from "@/lib/admin-api";
import { readAdminForm, readBoundedBody } from "@/lib/admin-form";
import { sameAdminOrigin, validAdminCsrf } from "@/lib/admin-security";
import { editorialRequest, getEditorialSession } from "@/lib/editorial-api";
import { formRevision, formValue } from "@/lib/editorial-form";
import { editorialId, type PublicationInfo } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";
import { siteUrl } from "@/lib/site";

/** Native forms of the publication list and the catalog; they also work without JavaScript. */
export async function POST(request: Request, { params }: RouteContext<"/[locale]/admin/editorial/actions">) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response(null, { status: 404 });
  if (!(await sameAdminOrigin())) return new Response(null, { status: 403 });
  const wantsJson = request.headers.get("accept") === "application/json";
  const redirect = (path: string) => wantsJson ? NextResponse.json({ ok: true, href: path }) : NextResponse.redirect(new URL(path, siteUrl), 303);
  let destination = `/${locale}/admin/publications`, notice = "saved";
  try {
    const session = await getEditorialSession();
    if (!session) return redirect(`/${locale}/admin/login`);
    let form: URLSearchParams | FormData;
    if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const bytes = await readBoundedBody(request, 5 * 1024 * 1024 + 16 * 1024);
      if (bytes instanceof Response) return bytes;
      try { form = await new Request("http://local.invalid", { method: "POST", headers: { "Content-Type": request.headers.get("content-type")! }, body: bytes }).formData(); }
      catch { return new Response(null, { status: 400 }); }
    } else {
      const parsed = await readAdminForm(request, 16 * 1024);
      if (parsed instanceof Response) return parsed;
      form = parsed;
    }
    const action = formValue(form, "action"), csrf = formValue(form, "csrf"), id = formValue(form, "id");
    if (id && !editorialId(id)) throw new AdminApiError(422);
    const catalogAction = ["author", "category", "remove-author", "remove-category"].includes(action);
    if (["upload", "remove-media"].includes(action)) destination = `/${locale}/admin/editorial?tab=media`;
    else if (catalogAction) destination = `/${locale}/admin/editorial`;
    const language = formValue(form, "language") || locale;
    if (!isLocale(language)) throw new AdminApiError(422);
    // List actions return to the list with its filters.
    const back = formValue(form, "back");
    if (["archive", "restore", "delete"].includes(action) && back.startsWith(`/${locale}/admin/publications`) && !back.startsWith("//")) destination = back;
    if (!(await validAdminCsrf(csrf))) throw new AdminApiError(403);
    if (action === "create") {
      const created = await editorialRequest<PublicationInfo>("/publications", { method: "POST", csrf, body: { locale: language } });
      destination = `/${locale}/admin/publications/${created.id}?language=${language}`;
      notice = "";
    } else if ((action === "archive" || action === "restore") && id) {
      await editorialRequest(`/publications/${id}/${action}`, { method: "POST", csrf });
      notice = action === "archive" ? "archived" : "restored";
    } else if (action === "delete" && id) {
      // Reserved to administrators; the API enforces the same permission.
      if (!session.user.permissions.includes("publication_deletion")) throw new AdminApiError(403);
      if (formValue(form, "confirmed") !== "on") throw new AdminApiError(422);
      await editorialRequest(`/publications/${id}`, { method: "DELETE", csrf });
      notice = "deleted";
    } else if (action === "author" || action === "category") {
      const body = action === "author"
        ? { name: formValue(form, "name"), kind: formValue(form, "kind") === "organization" ? "organization" : "person", bio_fr: formValue(form, "bio_fr"), bio_en: formValue(form, "bio_en") }
        : { name_fr: formValue(form, "name_fr"), slug_fr: formValue(form, "slug_fr"), name_en: formValue(form, "name_en"), slug_en: formValue(form, "slug_en") || null };
      await editorialRequest(`/${action === "author" ? "authors" : "categories"}${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", csrf, body: { ...body, expected_revision: formRevision(form) } });
    } else if ((action === "remove-author" || action === "remove-category") && id) {
      if (formValue(form, "confirmed") !== "on") throw new AdminApiError(422);
      await editorialRequest(`/${action === "remove-author" ? "authors" : "categories"}/${id}`, { method: "DELETE", csrf });
      notice = "referenceRemoved";
    } else if (action === "upload" && form instanceof FormData) {
      if (!session.user.permissions.includes("media")) throw new AdminApiError(403);
      const file = form.get("file");
      if (!(file instanceof File) || file.size > 5 * 1024 * 1024) throw new AdminApiError(422);
      const upload = new FormData(); upload.set("file", file); upload.set("label", formValue(form, "label"));
      await editorialRequest("/media", { method: "POST", csrf, body: upload });
    } else if (action === "remove-media" && id) {
      if (formValue(form, "confirmed") !== "on") throw new AdminApiError(422);
      await editorialRequest(`/media/${id}`, { method: "DELETE", csrf });
    } else throw new AdminApiError(422);
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) return redirect(`/${locale}/admin/login`);
    const status = error instanceof AdminApiError ? error.status : 0;
    const conflict = destination.includes("tab=media") ? "mediaInUse" : error instanceof AdminApiError && error.detail.code === "in_use" ? "referenceInUse" : "conflict";
    notice = ({ 403: "forbidden", 404: "notFound", 409: conflict, 413: "invalid", 422: "invalid" } as Record<number, string>)[status] ?? "failure";
  }
  const href = notice ? `${destination}${destination.includes("?") ? "&" : "?"}notice=${notice}` : destination;
  return wantsJson ? NextResponse.json({ ok: ["", "saved", "archived", "restored", "deleted", "referenceRemoved"].includes(notice), href, notice }) : redirect(href);
}
