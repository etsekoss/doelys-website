import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getContent } from "@/content";
import { careersFr } from "@/content/careers-fr";
import { careersEn } from "@/content/careers-en";
import { editorialFr } from "@/content/editorial-fr";
import { editorialEn } from "@/content/editorial-en";
import { AdminWorkspace } from "@/components/admin/workspace";
import { CareerError } from "@/components/admin/careers/error";
import { JobWorkspace } from "@/components/admin/careers/job-workspace";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { careersRequest, getCareersSession } from "@/lib/careers-api";
import type { JobOffer } from "@/lib/careers-types";
import { editorialId } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? careersFr : careersEn).admin.edit };
}

export default async function OfferPage({ params, searchParams }: PageProps<"/[locale]/admin/offers/[id]">) {
  const { locale } = await getContent(), { id } = await params, query = await searchParams;
  const texts = locale === "fr" ? careersFr : careersEn;
  let session, offer: JobOffer;
  try {
    session = await getCareersSession();
    if (session) {
      if (!editorialId(id)) throw new AdminApiError(404);
      offer = await careersRequest<JobOffer>(`/offers/${id}`);
    }
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    if (error instanceof AdminApiError && error.status === 404) notFound();
    return <CareerError status={error instanceof AdminApiError ? error.status : undefined} locale={locale} texts={texts} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  return <AdminWorkspace locale={locale} session={session} active="offers">
    <h1 className="visually-hidden">{texts.admin.edit}</h1><noscript><p className="admin-notice" role="alert">{texts.admin.requiresScript}</p></noscript>
    <JobWorkspace initial={offer!} locale={locale} language={isLocale(query.language) ? query.language : locale} csrf={csrf} texts={texts.admin}
      editorTexts={locale === "fr" ? editorialFr : editorialEn} canDelete={session.user.permissions.includes("career_deletion")} />
  </AdminWorkspace>;
}
