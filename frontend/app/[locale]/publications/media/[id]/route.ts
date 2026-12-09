import { editorialImage } from "@/lib/editorial-api";
import { editorialId } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";

export const dynamic = "force-dynamic";

/** Public only while a published version in this language references the image. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/publications/media/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !editorialId(id)) return new Response(null, { status: 404 });
  return editorialImage(`/media/${locale}/${id.toLowerCase()}`, { public: true });
}
