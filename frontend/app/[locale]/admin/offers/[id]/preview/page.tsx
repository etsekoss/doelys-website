import { notFound, redirect } from "next/navigation";
import { getContent } from "@/content";
import { careersFr } from "@/content/careers-fr";
import { careersEn } from "@/content/careers-en";
import { AdminWorkspace } from "@/components/admin/workspace";
import { CareerError } from "@/components/admin/careers/error";
import { JobView } from "@/components/careers/job-view";
import { AdminApiError } from "@/lib/admin-api";
import { careersRequest, getCareersSession } from "@/lib/careers-api";
import type { PublicJob } from "@/lib/careers-types";
import { editorialId } from "@/lib/editorial-types";
import { isLocale } from "@/lib/locales";

export default async function Preview({ params, searchParams }: PageProps<"/[locale]/admin/offers/[id]/preview">) {
  const { locale } = await getContent(), { id } = await params, query = await searchParams;
  const language = isLocale(query.language) ? query.language : locale, texts = locale === "fr" ? careersFr : careersEn;
  let session, job: PublicJob;
  try {
    session = await getCareersSession();
    if (session) {
      if (!editorialId(id)) throw new AdminApiError(404);
      job = await careersRequest<PublicJob>(`/offers/${id}/${language}/preview`);
    }
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    if (error instanceof AdminApiError && error.status === 404) notFound();
    return <CareerError status={error instanceof AdminApiError ? error.status : undefined} locale={locale} texts={texts} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  return <AdminWorkspace locale={locale} session={session} active="offers">
    <p className="admin-notice" role="note">{texts.admin.previewLabel}</p>
    <a className="admin-text-button" href={`/${locale}/admin/offers/${id}?language=${language}`}>{texts.admin.edit}</a>
    <JobView job={job!} locale={language} texts={language === "fr" ? careersFr : careersEn} back={`/${locale}/admin/offers`} />
  </AdminWorkspace>;
}
