"use server";

import { headers } from "next/headers";
import { createInquiry } from "./api";
import { type InquiryResult, inquiryFields } from "./inquiries";

export async function submitInquiry(
  _previous: InquiryResult | null,
  form: FormData,
): Promise<InquiryResult> {
  const text = (field: string) => String(form.get(field) ?? "");
  const values = Object.fromEntries(
    inquiryFields.map((field) => [field, text(field)]),
  );
  // The last address is the one added by our own reverse proxy. Others can be forged.
  const forwardedFor = (await headers()).get("x-forwarded-for") ?? "";
  const clientIp = forwardedFor.split(",").at(-1)!.trim();

  const result = await createInquiry(
    { ...values, locale: text("locale"), website: text("website") },
    clientIp,
  );
  return { ...result, values };
}
