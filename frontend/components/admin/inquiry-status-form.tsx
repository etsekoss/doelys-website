"use client";

import { useState } from "react";
import type { InquiriesContent } from "@/content/inquiries-fr";
import type { InquiryStatus } from "@/lib/admin-inquiries";
import type { Locale } from "@/lib/locales";

export function InquiryStatusForm({ locale, id, status, csrf, texts }: {
  locale: Locale; id: string; status: InquiryStatus; csrf: string; texts: InquiriesContent;
}) {
  const [pending, setPending] = useState(false);
  return <form className="admin-form" action={`/${locale}/admin/inquiries/${id}/status`} method="post" onSubmit={() => setPending(true)}>
    <input type="hidden" name="csrf" value={csrf} /><input type="hidden" name="expected_status" value={status} />
    <label htmlFor="inquiry-status">{texts.status}</label>
    <select key={status} id="inquiry-status" name="status" defaultValue={status}>
      {(["new", "in_progress", "closed"] as const).map(value => <option key={value} value={value}>{texts.statuses[value]}</option>)}
    </select>
    <button type="submit" className="button admin-primary" disabled={pending}>{pending ? texts.saving : texts.save}</button>
  </form>;
}
