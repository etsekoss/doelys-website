"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminApiError, adminCookiePolicy, adminRequest, type AdminLogin } from "./admin-api";
import { isLocale } from "./locales";
import { sameAdminOrigin } from "./admin-security";

export type AdminFormState = {
  error?: "invalid" | "rateLimited" | "unavailable" | "forbidden" | "logoutError";
  username?: string;
};

export async function loginAdmin(_previous: AdminFormState, form: FormData): Promise<AdminFormState> {
  if (!(await sameAdminOrigin())) return { error: "forbidden" };
  const locale = form.get("locale");
  if (!isLocale(locale)) return { error: "invalid" };
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const code = String(form.get("code") ?? "");
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username) || !password || password.length > 128 ||
      !code || code.length > 64) return { error: "invalid", username: username.slice(0, 64) };
  try {
    const forwarded = (await headers()).get("x-forwarded-for") ?? "";
    const result = await adminRequest<AdminLogin>("/login", {
      body: { username, password, code }, clientIp: forwarded.split(",").at(-1)?.trim() || "127.0.0.1",
    });
    const policy = adminCookiePolicy();
    const store = await cookies();
    const options = {
      httpOnly: true, secure: policy.secure, sameSite: "strict" as const, path: "/",
      expires: new Date(result.expires_at), priority: "high" as const,
    };
    store.set(policy.session, result.session_token, options);
    store.set(policy.csrf, result.csrf_token, options);
  } catch (error) {
    const status = error instanceof AdminApiError ? error.status : 503;
    return { error: status === 429 ? "rateLimited" : status >= 500 ? "unavailable" : "invalid", username };
  }
  redirect(`/${locale}/admin`);
}

