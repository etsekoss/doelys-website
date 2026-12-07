import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { adminCookiePolicy } from "./admin-api";
import { siteUrl } from "./site";

export async function sameAdminOrigin(): Promise<boolean> {
  const incoming = await headers();
  return incoming.get("origin") === new URL(siteUrl).origin &&
    !["cross-site", "same-site"].includes(incoming.get("sec-fetch-site") ?? "");
}

export async function validAdminCsrf(supplied: string): Promise<boolean> {
  const expected = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  return /^[A-Za-z0-9_-]{43}$/.test(supplied) && /^[A-Za-z0-9_-]{43}$/.test(expected) &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(supplied));
}
