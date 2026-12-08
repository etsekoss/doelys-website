import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { getCareersSession } from "@/lib/careers-api";
import { editorialId } from "@/lib/editorial-types";
import { cookies } from "next/headers";
import { isLocale } from "@/lib/locales";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": 'attachment; filename="cv.pdf"', "Content-Security-Policy": "sandbox", "X-Robots-Tag": "noindex, nofollow" };
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/admin/offers/documents/[id]">) {
  try {
    const { id, locale } = await params;
    if (!isLocale(locale)) return new Response(null, { status: 404, headers });
    if (!(await getCareersSession())) return new Response(null, { status: 401, headers });
    if (!editorialId(id)) return new Response(null, { status: 404, headers });
    const session = (await cookies()).get(adminCookiePolicy().session)?.value ?? "";
    const response = await fetch(`${process.env.API_URL}/v1/admin/careers/applications/${id}/cv`, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: { Authorization: `Bearer ${process.env.API_TOKEN}`, "X-Admin-Session": session } });
    if (!response.ok) return new Response(null, { status: response.status, headers });
    return new Response(response.body, { headers: { ...headers, "Content-Type": "application/pdf" } });
  } catch (error) { return new Response(null, { status: error instanceof AdminApiError ? error.status : 503, headers }); }
}
