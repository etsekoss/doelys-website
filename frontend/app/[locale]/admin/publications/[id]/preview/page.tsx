import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getContent } from "@/content";
import { editorialEn } from "@/content/editorial-en";
import { editorialFr } from "@/content/editorial-fr";
import { ArticleView } from "@/components/editorial/article-view";
import { EditorialError } from "@/components/admin/editorial-status";
import { AdminApiError } from "@/lib/admin-api";
import { editorialRequest, getEditorialSession } from "@/lib/editorial-api";
import { editorialId, privateImageSrc, type Article } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";
import { AdminIcon } from "@/components/admin/shell/admin-icon";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? editorialFr : editorialEn).previewLabel };
}

/** Authenticated preview of a draft or of the current public snapshot; never cached or indexed. */
export default async function PublicationPreview({ params, searchParams }: PageProps<"/[locale]/admin/publications/[id]/preview">) {
  const { locale } = await getContent(), { id } = await params, query = await searchParams;
  const texts = locale === "fr" ? editorialFr : editorialEn;
  const language = isLocale(query.language) ? query.language : locale;
  const source = query.source === "published" ? "published" : "draft";
  let session, article: Article;
  try {
    session = await getEditorialSession();
    if (session) {
      if (!editorialId(id)) throw new AdminApiError(404);
      article = await editorialRequest<Article>(`/publications/${id}/${language}/preview?source=${source}`);
    }
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    // A missing publication or version answers with a real 404 status.
    if (error instanceof AdminApiError && error.status === 404) notFound();
    return <EditorialError status={error instanceof AdminApiError ? error.status : undefined} texts={texts} locale={locale} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  return <div className="editorial-preview">
    <a className="admin-back" href={`/${locale}/admin/publications/${id}?language=${language}`}><AdminIcon name="arrowLeft" />{texts.backToEditor}</a>
    <p className="admin-notice editorial-preview-banner" role="note"><strong>{texts.previewLabel}</strong> {texts.previewHint}</p>
    {/* Article labels follow the content language, as on the public page. */}
    <ArticleView article={article!} texts={language === "fr" ? editorialFr : editorialEn}
      imageSrc={media => privateImageSrc(locale, media)} />
  </div>;
}
