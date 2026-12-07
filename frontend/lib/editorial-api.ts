import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { AdminApiError, adminCookiePolicy, getAdminSession } from "./admin-api";
import type { AdminPermission } from "./admin-api";
import type { Locale } from "./locales";
import type { Article, ArticleCard, ArticlePage, SitemapEntry } from "./editorial-types";

/** Keep only the documented error fields, so no unexpected value reaches the browser. */
async function errorDetail(response: Response) {
  try {
    const body = await response.json() as { code?: unknown; fields?: unknown };
    const fields = Array.isArray(body.fields) ? body.fields.filter((item): item is { field: string; code: string } =>
      typeof item?.field === "string" && typeof item?.code === "string").slice(0, 50) : [];
    return { code: typeof body.code === "string" ? body.code : undefined, fields };
  } catch { return {}; }
}

type Options = { public?: boolean; method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; csrf?: string };
export async function editorialResponse(path: string, options: Options = {}): Promise<Response> {
  const token = options.public ? "" : (await cookies()).get(adminCookiePolicy().session)?.value ?? "";
  const multipart = options.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${process.env.API_URL}/v1/${options.public ? "editorial" : "admin/editorial"}${path}`, {
      method: options.method ?? "GET",
      headers: { Authorization: `Bearer ${process.env.API_TOKEN}`, ...(multipart ? {} : { "Content-Type": "application/json" }),
        ...(token ? { "X-Admin-Session": token } : {}), ...(options.csrf ? { "X-CSRF-Token": options.csrf } : {}) },
      body: options.body === undefined ? undefined : multipart ? options.body as FormData : JSON.stringify(options.body),
      cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
  } catch { throw new AdminApiError(503); }
  if (!response.ok) throw new AdminApiError(response.status, await errorDetail(response));
  return response;
}
export async function editorialRequest<T>(path: string, options: Options = {}): Promise<T> {
  const response = await editorialResponse(path, options);
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
export async function getEditorialSession(permission: AdminPermission = "publications") {
  const session = await getAdminSession();
  if (session && !session.user.permissions.includes(permission)) throw new AdminApiError(403);
  return session;
}
export const readPublicArticle = cache((locale: Locale, slug: string) =>
  editorialRequest<Article>(`/publications/${locale}/${encodeURIComponent(slug)}`, { public: true }));
export const publicArticles = (locale: Locale, query = new URLSearchParams()) =>
  editorialRequest<ArticlePage>(`/publications/${locale}?${query}`, { public: true });
export const publicSitemap = () => editorialRequest<SitemapEntry[]>("/sitemap", { public: true });
/** Current address reached through a former one, or null when there is none. */
export async function publicRedirect(locale: Locale, slug: string): Promise<string | null> {
  try {
    return (await editorialRequest<{ slug: string }>(`/redirects/${locale}/${encodeURIComponent(slug)}`, { public: true })).slug;
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 404) return null;
    throw error;
  }
}

/** Up to three published suggestions: same category first, then the most recent. */
export async function relatedArticles(article: Article): Promise<ArticleCard[]> {
  const query = (category?: string) => new URLSearchParams({ page_size: "4", exclude: article.id, ...(category ? { category } : {}) });
  const sameCategory = article.category ? (await publicArticles(article.locale, query(article.category.id))).items : [];
  const items = sameCategory.length >= 3 ? sameCategory : [...sameCategory, ...(await publicArticles(article.locale, query())).items];
  return items.filter((item, index) => items.findIndex(other => other.id === item.id) === index).slice(0, 3);
}

/** Stream a WebP image from the API with headers that keep it out of shared caches. */
export async function editorialImage(path: string, options: Pick<Options, "public">): Promise<Response> {
  try {
    const response = await editorialResponse(path, options);
    return new Response(response.body, { headers: {
      "Content-Type": "image/webp", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    const status = error instanceof AdminApiError ? error.status : 503;
    return new Response(null, { status: [401, 403, 404].includes(status) ? status : 503, headers: { "Cache-Control": "no-store" } });
  }
}
