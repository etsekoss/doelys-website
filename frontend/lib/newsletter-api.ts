import "server-only";
import type { Locale } from "./locales";
import {
  newsletterConsentVersion,
  type SubscriptionResult,
  type TokenKind,
  type TokenResult,
} from "./newsletter";

/** Public newsletter calls: only the Next.js server holds the API address and token. */
function call(path: string, init: RequestInit & { clientIp?: string } = {}) {
  const { clientIp, ...options } = init;
  return fetch(`${process.env.API_URL}/v1/newsletter${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${process.env.API_TOKEN}`,
      ...(options.body && typeof options.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...(clientIp ? { "X-Client-IP": clientIp } : {}),
      ...options.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

export async function createSubscription(
  email: string,
  locale: Locale,
  clientIp: string,
): Promise<SubscriptionResult> {
  try {
    const response = await call("/subscriptions", {
      method: "POST",
      clientIp,
      body: JSON.stringify({ email, locale, consent: true, consent_version: newsletterConsentVersion }),
    });
    if (response.status === 202) return { status: "success" };
    if (response.status === 429) return { status: "too-many" };
    if (response.status === 422) {
      const error = (await response.json()) as { fields?: { field: string }[] };
      if (error.fields?.some(({ field }) => field === "email")) {
        return { status: "invalid", invalidFields: ["email"] };
      }
    }
    console.error("The API refused a newsletter subscription:", response.status);
  } catch (error) {
    console.error("The API is unavailable:", error);
  }
  return { status: "failure" };
}

export async function applyToken(kind: TokenKind, token: string): Promise<TokenResult> {
  try {
    const response = await call(`/${kind}`, { method: "POST", body: JSON.stringify({ token }) });
    if (response.ok) {
      const { status } = (await response.json()) as { status: string };
      if (status === "confirmed" || status === "unsubscribed" || status === "invalid") return { status };
    } else if (response.status === 422) {
      return { status: "invalid" };
    }
    console.error("The API refused a newsletter token:", response.status);
  } catch (error) {
    console.error("The API is unavailable:", error);
  }
  return { status: "failure" };
}

/** Image of a scheduled or sent campaign, kept out of shared caches like editorial images. */
export async function newsletterImage(locale: Locale, id: string): Promise<Response> {
  try {
    const response = await call(`/media/${locale}/${id}`);
    if (response.ok) {
      return new Response(response.body, {
        headers: { "Content-Type": "image/webp", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
    return new Response(null, { status: response.status === 404 ? 404 : 503, headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

const eventHeaders = ["svix-id", "svix-timestamp", "svix-signature"] as const;

/** Relay a provider event unchanged: the API checks its signature. */
export async function relayEmailEvent(body: ArrayBuffer, headers: Headers): Promise<number> {
  try {
    const response = await call("/events", {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/json",
        ...Object.fromEntries(eventHeaders.map((name) => [name, headers.get(name) ?? ""])),
      },
    });
    return response.status;
  } catch {
    return 503;
  }
}
