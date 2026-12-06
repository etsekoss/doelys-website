import "server-only";
import { type InquiryResult, inquiryFields } from "./inquiries";

/** Only the Next.js server calls the API: browsers never see its address or token. */
export async function createInquiry(
  inquiry: Record<string, string>,
  clientIp: string,
): Promise<InquiryResult> {
  try {
    const response = await fetch(`${process.env.API_URL}/v1/inquiries`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.API_TOKEN}`,
        "X-Client-IP": clientIp,
      },
      body: JSON.stringify(inquiry),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return { status: "success" };
    if (response.status === 429) return { status: "too-many" };

    const error = await response.json();
    const rejected = (error.fields as { field: string }[]).map(({ field }) => field);
    const invalidFields = inquiryFields.filter((field) => rejected.includes(field));
    if (invalidFields.length) return { status: "invalid", invalidFields };
    console.error("The API refused an inquiry:", response.status, error);
  } catch (error) {
    console.error("The API is unavailable:", error);
  }
  return { status: "failure" };
}
