import { readAdminForm } from "@/lib/admin-form";
import { isLocale } from "@/lib/locales";
import { isNewsletterToken, type TokenResult } from "@/lib/newsletter";
import { applyToken } from "@/lib/newsletter-api";
import { siteUrl } from "@/lib/site";

const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/** Native token forms also work without scripts and never put a token in the redirect. */
export async function POST(request: Request, { params }: RouteContext<"/[locale]/newsletter/submit">) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response(null, { status: 404, headers });
  const origin = request.headers.get("origin");
  // no-referrer makes native form Origin opaque in browsers. Fetch Metadata still proves that
  // the navigation came from this site; cross-site opaque origins are refused.
  const nativeSameOrigin = origin === "null" && request.headers.get("sec-fetch-site") === "same-origin" &&
    request.headers.get("sec-fetch-mode") === "navigate" && request.headers.get("sec-fetch-dest") === "document";
  if (origin !== new URL(siteUrl).origin && !nativeSameOrigin) return new Response(null, { status: 403, headers });
  const form = await readAdminForm(request);
  if (form instanceof Response) return new Response(null, { status: form.status, headers });
  const kind = form.get("kind"), token = form.get("token");
  const result: TokenResult = (kind === "confirm" || kind === "unsubscribe") && isNewsletterToken(token)
    ? await applyToken(kind, token) : { status: "invalid" };
  if (request.headers.get("accept")?.includes("application/json")) return Response.json(result, { headers });
  const page = kind === "unsubscribe" ? (locale === "fr" ? "desabonnement" : "unsubscribe") : "confirmation";
  return new Response(null, { status: 303, headers: { ...headers, Location: `/${locale}/newsletter/${page}?result=${result.status}` } });
}
