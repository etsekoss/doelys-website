import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getContent } from "@/content";
import { editorialFr } from "@/content/editorial-fr";
import { editorialEn } from "@/content/editorial-en";
import { AdminWorkspace } from "@/components/admin/workspace";
import { PublicationWorkspace } from "@/components/admin/editor/publication-workspace";
import { EditorialError } from "@/components/admin/editorial-status";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { editorialRequest, getEditorialSession } from "@/lib/editorial-api";
import { editorialId, type EditorialAuthor, type EditorialCategory, type EditorialMedia, type PublicationInfo } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? editorialFr : editorialEn).edit };
}

export default async function PublicationEditor({ params, searchParams }: PageProps<"/[locale]/admin/publications/[id]">) {
  const { locale } = await getContent(), { id } = await params, query = await searchParams;
  const texts = locale === "fr" ? editorialFr : editorialEn;
  const language = isLocale(query.language) ? query.language : locale;
  let session, publication: PublicationInfo, authors: EditorialAuthor[], categories: EditorialCategory[], media: EditorialMedia[];
  try {
    session = await getEditorialSession();
    if (session) {
      if (!editorialId(id)) throw new AdminApiError(404);
      [publication, authors, categories, media] = await Promise.all([
        editorialRequest<PublicationInfo>(`/publications/${id}`), editorialRequest<EditorialAuthor[]>("/authors"),
        editorialRequest<EditorialCategory[]>("/categories"), editorialRequest<EditorialMedia[]>("/media"),
      ]);
    }
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    // A missing or deleted publication answers with a real 404 status.
    if (error instanceof AdminApiError && error.status === 404) notFound();
    return <EditorialError status={error instanceof AdminApiError ? error.status : undefined} texts={texts} locale={locale} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  return <AdminWorkspace locale={locale} session={session} active="publications">
    <h1 className="visually-hidden">{texts.edit}</h1>
    <noscript><p className="admin-notice" role="alert">{texts.editor.requiresScript}</p></noscript>
    {/* One workspace per content language: switching language reloads its own draft and revision. */}
    <PublicationWorkspace key={language} locale={locale} language={language} csrf={csrf} initial={publication!} texts={texts}
      authors={authors!} categories={categories!} media={media!} canUpload={session.user.permissions.includes("media")}
      canDelete={session.user.permissions.includes("publication_deletion")} />
  </AdminWorkspace>;
}
