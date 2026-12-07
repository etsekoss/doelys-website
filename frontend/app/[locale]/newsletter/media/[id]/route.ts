import { editorialId } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";
import { newsletterImage } from "@/lib/newsletter-api";

export const dynamic = "force-dynamic";

/** Image of a newsletter: public only once an email of this language containing it may have left. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/newsletter/media/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !editorialId(id)) return new Response(null, { status: 404 });
  return newsletterImage(locale, id.toLowerCase());
}
