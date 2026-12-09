"use server";

import { headers } from "next/headers";
import { isLocale } from "./locales";
import {
  looksLikeEmail,
  type SubscriptionField,
  type SubscriptionResult,
} from "./newsletter";
import { createSubscription } from "./newsletter-api";

export async function subscribeToNewsletter(
  _previous: SubscriptionResult | null,
  form: FormData,
): Promise<SubscriptionResult> {
  const text = (field: string) => String(form.get(field) ?? "");
  const email = text("email").trim();
  const locale = text("locale");
  // Only a robot fills in the hidden field: it gets the usual answer and nothing is recorded.
  if (text("website")) return { status: "success" };
  const invalidFields: SubscriptionField[] = [];
  if (!looksLikeEmail(email)) invalidFields.push("email");
  if (form.get("consent") !== "on") invalidFields.push("consent");
  if (invalidFields.length || !isLocale(locale)) return { status: "invalid", invalidFields, email };

  // The last address is the one added by our own reverse proxy. Others can be forged.
  const forwardedFor = (await headers()).get("x-forwarded-for") ?? "";
  const clientIp = forwardedFor.split(",").at(-1)!.trim();
  const result = await createSubscription(email, locale, clientIp);
  return { ...result, email };
}

