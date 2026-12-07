import type { Locale } from "@/lib/locales";
import type { Result } from "../editor/operations";

export async function offerOperation<T>(locale: Locale, csrf: string, data: object): Promise<Result<T>> {
  try {
    const response = await fetch(`/${locale}/admin/offers/operations`, {
      method: "POST", cache: "no-store", credentials: "same-origin", body: JSON.stringify(data),
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    });
    const result = await response.json();
    if (response.ok && result.ok) return result as Result<T>;
    return { ok: false, status: response.status, code: result.code, fields: result.fields ?? [] };
  } catch { return { ok: false, status: 0, fields: [] }; }
}
