import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getContent } from "@/content";
import { editorialEn } from "@/content/editorial-en";
import { editorialFr } from "@/content/editorial-fr";
import { newsletterEn } from "@/content/newsletter-en";
import { newsletterFr } from "@/content/newsletter-fr";
import { CampaignWorkspace } from "@/components/admin/newsletter/campaign-workspace";
import { NewsletterError } from "@/components/admin/newsletter/newsletter-error";
import { AdminWorkspace } from "@/components/admin/workspace";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { editorialId, type EditorialMedia } from "@/lib/editorial-types";
import { getNewsletterSession, newsletterRequest } from "@/lib/newsletter-admin";
import type { Audience, Campaign } from "@/lib/newsletter-types";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? newsletterFr : newsletterEn).admin.workspace.title };
}

export default async function CampaignPage({ params }: PageProps<"/[locale]/admin/newsletter/campaigns/[id]">) {
  const { locale } = await getContent(), { id } = await params;
  const texts = (locale === "fr" ? newsletterFr : newsletterEn).admin;
  let session, campaign: Campaign, audience: Audience, media: EditorialMedia[];
  try {
    session = await getNewsletterSession();
    if (session) {
      if (!editorialId(id)) throw new AdminApiError(404);
      [campaign, audience, media] = await Promise.all([
        newsletterRequest<Campaign>(`/campaigns/${id}`), newsletterRequest<Audience>("/audience"),
        newsletterRequest<EditorialMedia[]>("/media"),
      ]);
    }
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    // A missing or deleted campaign answers with a real 404 status.
    if (error instanceof AdminApiError && error.status === 404) notFound();
    return <NewsletterError status={error instanceof AdminApiError ? error.status : undefined} texts={texts} locale={locale} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  return <AdminWorkspace locale={locale} session={session} active="campaigns">
    <h1 className="visually-hidden">{texts.workspace.title}</h1>
    <noscript><p className="admin-notice" role="alert">{texts.workspace.requiresScript}</p></noscript>
    <CampaignWorkspace locale={locale} csrf={csrf} initial={campaign!} audience={audience!} media={media!} texts={texts}
      editorTexts={locale === "fr" ? editorialFr : editorialEn} canDelete={session.user.permissions.includes("newsletter_deletion")}
      canUpload={session.user.permissions.includes("media")} />
  </AdminWorkspace>;
}
