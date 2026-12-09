import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { siteUrl } from "./site";
import type { ApiErrorDetail } from "./api-errors";

export type { ApiFieldError } from "./api-errors";

export type AdminRole = "admin" | "editor" | "marketing" | "recruiter";
export type AdminPermission = "accounts" | "audit" | "inquiries" | "publications" | "publication_deletion" | "media" | "newsletter" | "newsletter_deletion" | "careers" | "career_deletion" | "application_deletion";
export type AdminSession = {
  user: { id: string; username: string; role: AdminRole; permissions: AdminPermission[] };
  created_at: string;
  expires_at: string;
  recovery_used: boolean;
};
export type AdminLogin = AdminSession & { session_token: string; csrf_token: string };
export type AdminAuditEvent = { id: string; actor_id: string | null; action: string; target_id: string | null; created_at: string };

export class AdminApiError extends Error {
  /** Machine-readable code and field errors returned by the API, when it provides them. */
  constructor(public readonly status: number, public readonly detail: ApiErrorDetail = {}) {
    super("Administrator request failed");
  }
}

export function adminCookiePolicy() {
  const url = new URL(siteUrl);
  const localHttp = process.env.ADMIN_ALLOW_LOCAL_HTTP === "true" &&
    url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !localHttp) throw new AdminApiError(503);
  const secure = !localHttp;
  return {
    secure,
    session: secure ? "__Host-doelys-admin" : "doelys-admin-local",
    csrf: secure ? "__Host-doelys-csrf" : "doelys-csrf-local",
  };
}

type Endpoint = "/login" | "/session" | "/logout" | "/logout-all" | "/audit" | "/dashboard" | "/inquiries" | `/inquiries/${string}`;

/** Fixed endpoints and headers: this is not a generic proxy for browser requests. */
export async function adminRequest<T>(
  endpoint: Endpoint,
  options: { body?: Record<string, string>; csrf?: string; clientIp?: string; method?: "PATCH"; query?: URLSearchParams } = {},
): Promise<T> {
  const policy = adminCookiePolicy();
  const token = (await cookies()).get(policy.session)?.value ?? "";
  let response: Response;
  try {
    response = await fetch(`${process.env.API_URL}/v1/admin${endpoint}${options.query?.size ? `?${options.query}` : ""}`, {
      method: options.method ?? (["/login", "/logout", "/logout-all"].includes(endpoint) ? "POST" : "GET"),
      headers: {
        Authorization: `Bearer ${process.env.API_TOKEN}`,
        "Content-Type": "application/json",
        "X-Admin-Session": token,
        ...(options.csrf ? { "X-CSRF-Token": options.csrf } : {}),
        ...(options.clientIp ? { "X-Client-IP": options.clientIp } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Never log a request object, credentials, cookies or API error bodies.
    throw new AdminApiError(503);
  }
  if (!response.ok) throw new AdminApiError(response.status);
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export const getAdminSession = cache(async (): Promise<AdminSession | null> => {
  const token = (await cookies()).get(adminCookiePolicy().session)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  try {
    return await adminRequest<AdminSession>("/session");
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) return null;
    throw error;
  }
});
