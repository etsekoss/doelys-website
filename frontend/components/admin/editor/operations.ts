import type { Locale } from "@/lib/locales";

export type FieldIssue = { field: string; code: string };
export type Failure = { ok: false; status: number; code?: string; fields: FieldIssue[] };
export type Result<T> = ({ ok: true } & T) | Failure;

async function send<T>(locale: Locale, csrf: string, body: BodyInit, json: boolean): Promise<Result<T>> {
  try {
    const response = await fetch(`/${locale}/admin/editorial/operations`, {
      method: "POST", body, credentials: "same-origin", cache: "no-store",
      headers: { Accept: "application/json", "X-CSRF-Token": csrf, ...(json ? { "Content-Type": "application/json" } : {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok && data?.ok) return data as Result<T>;
    return { ok: false, status: response.status || 0, code: typeof data?.code === "string" ? data.code : undefined,
      fields: Array.isArray(data?.fields) ? data.fields : [] };
  } catch {
    return { ok: false, status: 0, fields: [] };
  }
}

/** Workspace operation through the same-origin Next.js route; the browser never calls the API. */
export const operate = <T>(locale: Locale, csrf: string, body: Record<string, unknown>) =>
  send<T>(locale, csrf, JSON.stringify(body), true);

export function uploadImage<T>(locale: Locale, csrf: string, file: File) {
  const form = new FormData();
  form.set("action", "upload");
  form.set("file", file);
  form.set("label", file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120));
  return send<T>(locale, csrf, form, false);
}
