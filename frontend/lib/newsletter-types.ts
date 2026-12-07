import type { EditorialBlock } from "./editorial-types";
import type { Locale } from "./locales";

export const subscriberStatuses = ["pending", "active", "unsubscribed", "suppressed"] as const;
export type SubscriberStatus = (typeof subscriberStatuses)[number];
export const campaignStatuses = ["draft", "scheduled", "sending", "paused", "sent", "cancelled"] as const;
export type CampaignStatus = (typeof campaignStatuses)[number];

export type Subscriber = {
  id: string; email: string; locale: Locale; status: SubscriberStatus; consent_version: string; consent_at: string;
  confirmed_at: string | null; unsubscribed_at: string | null; suppressed_at: string | null;
  suppression_reason: "bounce" | "complaint" | "manual" | null; created_at: string;
};
export type SubscriberCounts = Record<SubscriberStatus | "active_fr" | "active_en", number>;
export type SubscriberPage = { items: Subscriber[]; total: number; page: number; page_size: number; counts: SubscriberCounts };

export type CampaignContent = { subject: string; preheader: string; blocks: EditorialBlock[] };
export type CampaignVersion = { locale: Locale; enabled: boolean; content: CampaignContent; frozen: boolean };
export type CampaignStats = Record<"pending" | "sent" | "failed" | "skipped" | "cancelled" | "delivered" | "bounced" | "complained", number>;
export type Campaign = {
  id: string; name: string; status: CampaignStatus; revision: number; scheduled_at: string | null; launched_at: string | null;
  completed_at: string | null; created_at: string; updated_at: string; versions: CampaignVersion[]; stats: CampaignStats;
};
export type CampaignSummary = Omit<Campaign, "versions" | "revision" | "created_at"> & {
  subjects: Partial<Record<Locale, string>>; languages: Locale[];
};
export type CampaignPage = { items: CampaignSummary[]; total: number; page: number; page_size: number };
export type Audience = Record<Locale, number>;
export type EmailPreview = { subject: string; preheader: string; html: string; text: string };

export const campaignImageSrc = (locale: Locale, id: string) => `/${locale}/admin/newsletter/media/${id}`;
export const emptyCampaignContent: CampaignContent = { subject: "", preheader: "", blocks: [] };

export const adminDateTime = (locale: Locale, iso: string) => new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris",
}).format(new Date(iso));

/** Offset of Paris from UTC at a given instant, in minutes. */
function parisOffset(instant: number) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(instant)).map(part => [part.type, part.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - instant) / 60_000);
}

/** A date and time typed in Paris time ("2026-12-24T09:30"), as an exact instant. */
export function parisToInstant(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  // Two passes settle the offset around daylight saving changes.
  let instant = wall - parisOffset(wall) * 60_000;
  instant = wall - parisOffset(instant) * 60_000;
  return Number.isNaN(instant) ? null : new Date(instant);
}

/** An instant as the value of a datetime-local field, in Paris time. */
export function instantToParis(date: Date): string {
  const shifted = new Date(date.getTime() + parisOffset(date.getTime()) * 60_000);
  return shifted.toISOString().slice(0, 16);
}
