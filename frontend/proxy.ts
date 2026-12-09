import { type NextRequest, NextResponse } from "next/server";
import { isLocale } from "@/lib/locales";

/** Adds the visitor's language to addresses that have none. French is the default. */
export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  if (isLocale(url.pathname.split("/")[1])) return;

  const accepted = request.headers.get("accept-language") ?? "";
  const locale =
    accepted
      .split(",")
      .map((language) => language.trim().slice(0, 2).toLowerCase())
      .find(isLocale) ?? "fr";
  url.pathname = `/${locale}${url.pathname === "/" ? "" : url.pathname}`;
  const response = NextResponse.redirect(url);
  // The destination depends on the visitor's language: shared caches must keep one per language.
  response.headers.set("Vary", "Accept-Language");
  return response;
}

export const config = {
  // Skip Next.js assets, files with an extension and provider webhooks, which have no language.
  matcher: "/((?!_next|webhooks/|.*\\.).*)",
};
