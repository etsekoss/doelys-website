"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { NewsletterContent } from "@/content/newsletter-fr";
import type { Locale } from "@/lib/locales";
import type { Campaign } from "@/lib/newsletter-types";
import { newsletterOperate } from "./operations";

/** A label and a button class can be given where the action appears outside the campaign list. */
export function CreateCampaign({ locale, csrf, texts, label, className = "button admin-primary" }: {
  locale: Locale; csrf: string; texts: NewsletterContent["admin"]; label?: ReactNode; className?: string;
}) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const create = async () => {
    setBusy(true); setError("");
    const result = await newsletterOperate<{ campaign: Campaign }>(locale, csrf, { action: "create" });
    if (result.ok) { router.push(`/${locale}/admin/newsletter/campaigns/${result.campaign.id}`); return; }
    setBusy(false);
    setError(result.status === 401 || result.status === 403 ? texts.forbidden : texts.failure);
  };
  return <div className="campaign-create">
    <button type="button" className={className} disabled={busy} onClick={() => void create()}>
      {busy ? texts.campaignList.creating : label ?? texts.campaignList.create}
    </button>
    {error && <p className="field-error" role="alert">{error}</p>}
  </div>;
}
