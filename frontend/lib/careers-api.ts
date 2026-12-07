import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { AdminApiError, adminCookiePolicy, getAdminSession } from "./admin-api";
import type { CareerConfig, PublicJob, PublicJobPage } from "./careers-types";
import type { SitemapEntry } from "./editorial-types";
import type { Locale } from "./locales";

type Options = { public?: boolean; method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; csrf?: string };

export async function careersRequest<T>(path: string, options: Options = {}): Promise<T> {
  const token = options.public ? "" : (await cookies()).get(adminCookiePolicy().session)?.value ?? "";
  let response: Response;
  try {
    response = await fetch(`${process.env.API_URL}/v1/${options.public ? "careers" : "admin/careers"}${path}`, {
      method: options.method ?? "GET", cache: "no-store", signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${process.env.API_TOKEN}`, "Content-Type": "application/json",
        ...(!options.public ? { "X-Admin-Session": token } : {}), ...(options.csrf ? { "X-CSRF-Token": options.csrf } : {}) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch { throw new AdminApiError(503); }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const fields = Array.isArray(data.fields) ? data.fields.filter((item: { field?: unknown; code?: unknown }) => typeof item?.field === "string" && typeof item?.code === "string").slice(0, 100) : [];
    throw new AdminApiError(response.status, { code: typeof data.code === "string" ? data.code : undefined, fields });
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export async function getCareersSession() {
  const session = await getAdminSession();
  if (session && !session.user.permissions.includes("careers")) throw new AdminApiError(403);
  return session;
}
export const readPublicJob = cache((locale: Locale, slug: string) => careersRequest<PublicJob>(`/${locale}/offers/${encodeURIComponent(slug)}`, { public: true }));
export const publicJobs = (locale: Locale, page = 1) => careersRequest<PublicJobPage>(`/${locale}/offers?page=${page}`, { public: true });
export const publicCareerConfig = () => careersRequest<CareerConfig>("/settings", { public: true });
export const jobSitemap = () => careersRequest<SitemapEntry[]>("/sitemap", { public: true });
