import "server-only";
import { cookies } from "next/headers";
import { AdminApiError, adminCookiePolicy, getAdminSession, type AdminPermission } from "./admin-api";

type Options = { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; csrf?: string; query?: URLSearchParams };

/** Keep only the documented error fields, so no unexpected value reaches the browser. */
async function errorDetail(response: Response) {
  try {
    const body = await response.json() as { code?: unknown; fields?: unknown };
    const fields = Array.isArray(body.fields) ? body.fields.filter((item): item is { field: string; code: string } =>
      typeof item?.field === "string" && typeof item?.code === "string").slice(0, 50) : [];
    return { code: typeof body.code === "string" ? body.code : undefined, fields };
  } catch { return {}; }
}

/** Newsletter administration calls, with the session of the signed-in person. */
export async function newsletterResponse(path: string, options: Options = {}): Promise<Response> {
  const token = (await cookies()).get(adminCookiePolicy().session)?.value ?? "";
  let response: Response;
  try {
    response = await fetch(`${process.env.API_URL}/v1/admin/newsletter${path}${options.query?.size ? `?${options.query}` : ""}`, {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Bearer ${process.env.API_TOKEN}`, "Content-Type": "application/json", "X-Admin-Session": token,
        ...(options.csrf ? { "X-CSRF-Token": options.csrf } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
  } catch { throw new AdminApiError(503); }
  if (!response.ok) throw new AdminApiError(response.status, await errorDetail(response));
  return response;
}

export async function newsletterRequest<T>(path: string, options: Options = {}): Promise<T> {
  const response = await newsletterResponse(path, options);
  return response.status === 202 || response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export async function getNewsletterSession(permission: AdminPermission = "newsletter") {
  const session = await getAdminSession();
  if (session && !session.user.permissions.includes(permission)) throw new AdminApiError(403);
  return session;
}

/** Library image for composing a campaign; the API checks the newsletter permission. */
export async function newsletterImage(id: string): Promise<Response> {
  try {
    const response = await newsletterResponse(`/media/${id}`);
    return new Response(response.body, { headers: {
      "Content-Type": "image/webp", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    const status = error instanceof AdminApiError ? error.status : 503;
    return new Response(null, { status: [401, 403, 404].includes(status) ? status : 503, headers: { "Cache-Control": "no-store" } });
  }
}
