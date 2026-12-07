import type { NextRequest } from "next/server";
import { isLocale } from "@/lib/locales";
import { isNewsletterToken, newsletterPages } from "@/lib/newsletter";
import { applyToken } from "@/lib/newsletter-api";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/** One-click unsubscription (RFC 8058): mail clients post here from the List-Unsubscribe header. */
export async function POST(request: NextRequest, { params }: RouteContext<"/[locale]/newsletter/one-click">) {
  const { locale } = await params;
  const token = request.nextUrl.searchParams.get("token");
  if (!isLocale(locale) || !isNewsletterToken(token)) return new Response(null, { status: 404, headers: noStore });
  const { status } = await applyToken("unsubscribe", token);
  const code = status === "unsubscribed" ? 200 : status === "invalid" ? 404 : 503;
  return new Response(null, { status: code, headers: noStore });
}

/** Opened in a browser instead: show the usual page, which asks before acting. */
export async function GET(request: NextRequest, { params }: RouteContext<"/[locale]/newsletter/one-click">) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response(null, { status: 404, headers: noStore });
  const page = Object.entries(newsletterPages[locale]).find(([, kind]) => kind === "unsubscribe")![0];
  const target = new URL(`/${locale}/newsletter/${page}`, request.nextUrl);
  const token = request.nextUrl.searchParams.get("token");
  if (isNewsletterToken(token)) target.searchParams.set("token", token);
  return new Response(null, { status: 303, headers: { ...noStore, Location: `${target.pathname}${target.search}` } });
}
