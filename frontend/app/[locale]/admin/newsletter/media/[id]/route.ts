import { editorialId } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";
import { newsletterImage } from "@/lib/newsletter-admin";

export const dynamic = "force-dynamic";

/** Library images for campaigns: the API checks the session and the newsletter permission. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/admin/newsletter/media/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !editorialId(id)) return new Response(null, { status: 404 });
  return newsletterImage(id.toLowerCase());
}
