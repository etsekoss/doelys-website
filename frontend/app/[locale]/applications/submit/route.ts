import { readBoundedBody } from "@/lib/admin-form";
import { applicationFields, applicationPath, maxCvBytes, type ApplicationField, type ApplicationResult } from "@/lib/applications";
import { isLocale } from "@/lib/locales";
import { siteUrl } from "@/lib/site";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };
export async function POST(request: Request, { params }: RouteContext<"/[locale]/applications/submit">) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response(null, { status: 404, headers });
  const origin = request.headers.get("origin"), site = request.headers.get("sec-fetch-site");
  const nativeSameOrigin = origin === "null" && site === "same-origin" && request.headers.get("sec-fetch-mode") === "navigate" && request.headers.get("sec-fetch-dest") === "document";
  if ((origin !== new URL(siteUrl).origin && !nativeSameOrigin) || site === "cross-site" || site === "same-site") return new Response(null, { status: 403, headers });
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data")) return new Response(null, { status: 415, headers });
  const requestedOffer = new URL(request.url).searchParams.get("offer") ?? "";
  let safeId = /^[a-f0-9-]{36}$/.test(requestedOffer) ? requestedOffer : undefined;
  const finish = (result: ApplicationResult, status: number) => {
    if (request.headers.get("accept")?.includes("application/json")) return Response.json(result, { status, headers });
    const query = new URLSearchParams({ ...(safeId ? { offer: safeId } : {}), result: result.status, ...(result.fields ? { fields: Object.keys(result.fields).join(",") } : {}) });
    return new Response(null, { status: 303, headers: { ...headers, Location: `${applicationPath(locale)}?${query}` } });
  };
  const bytes = await readBoundedBody(request, maxCvBytes + 64 * 1024);
  if (bytes instanceof Response) return finish({ status: "invalid", fields: { cv: "cv_size" } }, bytes.status);
  let form: FormData;
  try { form = await new Request("http://internal.invalid", { method: "POST", headers: { "Content-Type": type }, body: bytes }).formData(); }
  catch { return finish({ status: "invalid", fields: { cv: "invalid_cv" } }, 400); }
  const offer = String(form.get("offer_id") ?? "");
  safeId ??= /^[a-f0-9-]{36}$/.test(offer) ? offer : undefined;
  form.set("locale", locale);
  if (form.get("website")) return finish({ status: "received" }, 201);
  try {
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",").at(-1)!.trim();
    const response = await fetch(`${process.env.API_URL}/v1/careers/applications`, { method: "POST", body: form, cache: "no-store", signal: AbortSignal.timeout(35_000), headers: { Authorization: `Bearer ${process.env.API_TOKEN}`, "X-Client-IP": ip } });
    if (response.status === 201) return finish({ status: "received" }, 201);
    if (response.status === 429) return finish({ status: "too-many" }, 429);
    const detail = await response.json().catch(() => ({}));
    if (response.status === 409 && detail.code === "applications_closed") return finish({ status: "closed" }, 409);
    if ([400, 413, 422].includes(response.status)) {
      const fields: Partial<Record<ApplicationField, string>> = {};
      for (const item of Array.isArray(detail.fields) ? detail.fields : []) if (applicationFields.includes(item.field)) fields[item.field as ApplicationField] = item.code === "unsafe_cv" ? "unsafe_cv" : "invalid";
      if (response.status === 413) fields.cv = "cv_size";
      return finish({ status: "invalid", fields }, response.status);
    }
  } catch { /* Do not log request data, documents or provider errors. */ }
  return finish({ status: "failure" }, 503);
}
