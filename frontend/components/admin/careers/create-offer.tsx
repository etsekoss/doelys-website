"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CareersContent } from "@/content/careers-fr";
import type { JobOffer } from "@/lib/careers-types";
import type { Locale } from "@/lib/locales";
import { offerOperation } from "./operations";

export function CreateOffer({ locale, csrf, texts }: { locale: Locale; csrf: string; texts: CareersContent["admin"] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <div><button type="button" className="button admin-primary" disabled={busy} onClick={async () => {
    setBusy(true); setError("");
    const result = await offerOperation<{ offer: JobOffer }>(locale, csrf, { action: "create" });
    if (result.ok) { router.push(`/${locale}/admin/offers/${result.offer.id}?language=${locale}`); return; }
    setBusy(false); setError(result.status === 401 || result.status === 403 ? texts.forbidden : texts.failure);
  }}>{busy ? texts.creating : texts.create}</button>{error && <p className="field-error" role="alert">{error}</p>}</div>;
}
