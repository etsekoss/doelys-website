import { getContent } from "@/content";
import { editorialEn } from "@/content/editorial-en";
import { editorialFr } from "@/content/editorial-fr";
import { EditorialError } from "@/components/admin/editorial-status";

/** Missing or deleted publication, for the editor and its preview: rendered with a 404 status. */
export default async function PublicationNotFound() {
  const { locale } = await getContent();
  return <EditorialError status={404} texts={locale === "fr" ? editorialFr : editorialEn} locale={locale} />;
}
