import type { Locale } from "./locales";

/** Version of the consent text shown in the form: a new wording needs a new version. */
export const newsletterConsentVersion = "2026-12-07";

export type SubscriptionField = "email" | "consent";

export type SubscriptionResult = {
  status: "success" | "invalid" | "too-many" | "failure";
  invalidFields?: SubscriptionField[];
  /** What the visitor typed, to fill the form again when scripts are disabled. */
  email?: string;
};

export type TokenKind = "confirm" | "unsubscribe";

export type TokenResult = { status: "confirmed" | "unsubscribed" | "invalid" | "failure" };

/** Addresses of the pages reached from the emails, after /{locale}/newsletter/. */
export const newsletterPages: Record<Locale, Record<string, TokenKind>> = {
  fr: { confirmation: "confirm", desabonnement: "unsubscribe" },
  en: { confirmation: "confirm", unsubscribe: "unsubscribe" },
};

export const isNewsletterToken = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

/** Same rule as the browser's own check of an email field. */
export const looksLikeEmail = (value: string) =>
  value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
