import type { Locale } from "./locales";

export const applicationFields = ["first_name", "last_name", "email", "phone", "cover_letter", "linkedin", "portfolio", "desired_role", "cv", "privacy"] as const;
export type ApplicationField = typeof applicationFields[number];
export type ApplicationResult = { status: "received" | "invalid" | "failure" | "closed" | "too-many"; fields?: Partial<Record<ApplicationField, string>> };
export const applicationPrivacyVersion = "applications-2026-12-08-retention-draft";
export const maxCvBytes = 5 * 1024 * 1024;
export const applicationPath = (locale: Locale, offerId?: string) => `/${locale}/${locale === "fr" ? "candidature" : "apply"}${offerId ? `?offer=${offerId}` : ""}`;
