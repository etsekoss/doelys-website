import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { applicationsFr } from "@/content/applications-fr";
import { applicationsEn } from "@/content/applications-en";
import { SitePage } from "@/components/site-page";
import { AdminApiError } from "@/lib/admin-api";
import { careersRequest } from "@/lib/careers-api";
import { careersPath } from "@/lib/careers-types";
import { applicationFields, applicationPath, type ApplicationResult, type ApplicationField } from "@/lib/applications";
import { editorialId } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";
import { ApplicationForm, ApplicationConfirmation } from "./application-form";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export const applicationMetadata = (locale: Locale): Metadata => ({ title: (locale === "fr" ? applicationsFr : applicationsEn).title, robots: { index: false, follow: false } });
export async function ApplicationPage({ params, searchParams }: Props, expected: Locale) {
  const { locale } = await params;
  if (locale !== expected) notFound();
  const t = locale === "fr" ? applicationsFr : applicationsEn, query = await searchParams;
  const offerId = query.offer;
  if (offerId !== undefined && !editorialId(offerId)) notFound();
  const target = (language: Locale) => careersRequest<{ title: string }>(`/${language}/application-target${offerId ? `?offer_id=${offerId}` : ""}`, { public: true });
  let title = "", available = true, failure = false;
  try {
    title = (await target(locale)).title;
  } catch (error) { available = false; failure = !(error instanceof AdminApiError) || error.status !== 409; }
  // Like the offer pages, the language link keeps this form when the offer is published in the other language.
  const language: Locale = locale === "fr" ? "en" : "fr";
  let translated = offerId ? careersPath(language) : applicationPath(language);
  if (offerId && available) translated = await target(language).then(() => applicationPath(language, offerId), () => `${careersPath(language)}?translation=missing`);
  const result = typeof query.result === "string" && ["received", "invalid", "failure", "closed", "too-many"].includes(query.result) ? query.result as ApplicationResult["status"] : undefined;
  const invalidFields = typeof query.fields === "string" ? query.fields.split(",").filter((field): field is ApplicationField => applicationFields.includes(field as ApplicationField)) : [];
  return <SitePage translatedPath={translated.replace(`/${language}`, "")}>
    <article className="simple-page application-page" data-section="light"><div className="wrap">
      <a className="job-back" href={careersPath(locale)}><span aria-hidden="true">←</span> {t.back}</a>
      <h1 className="section-title">{t.title}</h1>
      <p className="application-target">{title || t.spontaneous}</p>
      {result === "received" ? <ApplicationConfirmation texts={t} /> : !available ? <p role="alert">{failure ? t.failure : t.closed}</p> : <>
        <ApplicationForm locale={locale} offerId={typeof offerId === "string" ? offerId : undefined} submissionId={randomUUID()} texts={t}
          initial={result ? { status: result, fields: Object.fromEntries(invalidFields.map(field => [field, "invalid"])) } : undefined} />
      </>}
    </div></article>
  </SitePage>;
}
