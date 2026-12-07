import { editorialImage } from "@/lib/editorial-api";
import { editorialId } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";

export const dynamic = "force-dynamic";

/** Private media: the API checks the session and the media permission on every request. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/admin/editorial/media/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !editorialId(id)) return new Response(null, { status: 404 });
  return editorialImage(`/media/${id.toLowerCase()}`, { public: false });
}
