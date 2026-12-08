import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AdminApiError, adminCookiePolicy, adminRequest } from "@/lib/admin-api";
import { sameAdminOrigin, validAdminCsrf } from "@/lib/admin-security";
import { isLocale } from "@/lib/locales";
import { siteUrl } from "@/lib/site";

/** A full document navigation also discards the private client router state on logout. */
export async function POST(request: Request, { params }: RouteContext<"/[locale]/admin/logout">) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response(null, { status: 404 });
  if (!(await sameAdminOrigin())) return new Response(null, { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))
    return new Response(null, { status: 415 });
  const redirect = (path: string) => NextResponse.redirect(new URL(`/${locale}/admin${path}`, siteUrl), 303);
  // This route only accepts a tiny URL-encoded form, including when Content-Length is absent.
  const reader = request.body?.getReader();
  let encoded = "";
  let bytes = 0;
  if (!reader) return new Response(null, { status: 400 });
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2048) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      encoded += decoder.decode(value, { stream: true });
    }
    encoded += decoder.decode();
    const form = new URLSearchParams(encoded);
    const csrf = form.get("csrf") ?? "";
    if (!(await validAdminCsrf(csrf))) return redirect("/account?notice=forbidden");
    await adminRequest(form.get("all") === "true" ? "/logout-all" : "/logout", { csrf });
  } catch (error) {
    // An expired session is already unusable; an outage must not claim global revocation.
    // Failures return to the account page, which holds both sign-out forms.
    if (!(error instanceof AdminApiError && error.status === 401)) return redirect("/account?notice=logoutError");
  }
  const store = await cookies();
  const policy = adminCookiePolicy();
  store.delete(policy.session);
  store.delete(policy.csrf);
  return redirect("/login");
}
