"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { CareersContent } from "@/content/careers-fr";
import type { JobOffer } from "@/lib/careers-types";
import type { Locale } from "@/lib/locales";
import { offerOperation } from "./operations";

/** A label and a button class can be given where the action appears outside the opening list. */
export function CreateOffer({ locale, csrf, texts, label, className = "button admin-primary" }: {
  locale: Locale; csrf: string; texts: CareersContent["admin"]; label?: ReactNode; className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <div><button type="button" className={className} disabled={busy} onClick={async () => {
    setBusy(true); setError("");
    const result = await offerOperation<{ offer: JobOffer }>(locale, csrf, { action: "create" });
    if (result.ok) { router.push(`/${locale}/admin/offers/${result.offer.id}?language=${locale}`); return; }
    setBusy(false); setError(result.status === 401 || result.status === 403 ? texts.forbidden : texts.failure);
  }}>{busy ? texts.creating : label ?? texts.create}</button>{error && <p className="field-error" role="alert">{error}</p>}</div>;
}
