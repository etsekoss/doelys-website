import type { Locale } from "@/lib/locales";
import type { Result } from "../editor/operations";

/** Newsletter operation through the same-origin Next.js route; the browser never calls the API. */
export async function newsletterOperate<T>(locale: Locale, csrf: string, body: Record<string, unknown>): Promise<Result<T>> {
  try {
    const response = await fetch(`/${locale}/admin/newsletter/operations`, {
      method: "POST", body: JSON.stringify(body), credentials: "same-origin", cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": csrf },
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok && data?.ok) return data as Result<T>;
    return { ok: false, status: response.status || 0, code: typeof data?.code === "string" ? data.code : undefined,
      fields: Array.isArray(data?.fields) ? data.fields : [] };
  } catch {
    return { ok: false, status: 0, fields: [] };
  }
}
