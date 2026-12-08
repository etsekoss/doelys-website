import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { careersFr } from "@/content/careers-fr";
import { careersEn } from "@/content/careers-en";
import { SitePage } from "@/components/site-page";
import { StructuredData } from "@/components/structured-data";
import { AdminApiError } from "@/lib/admin-api";
import { publicCareerConfig, publicJobs, readPublicJob } from "@/lib/careers-api";
import { careersPath, type PublicJob, type PublicJobPage } from "@/lib/careers-types";
import { isLocale, type Locale } from "@/lib/locales";
import { openGraph } from "@/lib/metadata";
import { siteName } from "@/lib/site";
import { breadcrumbs } from "@/lib/structured-data";
import { JobView } from "./job-view";
import { applicationPath } from "@/lib/applications";

export type IndexProps = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export type JobProps = { params: Promise<{ locale: string; slug: string }> };
const textsOf = (locale: Locale) => locale === "fr" ? careersFr : careersEn;
const other = (locale: Locale) => locale === "fr" ? "en" : "fr";
const validLocale = async (params: IndexProps["params"], expected: Locale) => {
  const { locale } = await params;
  if (!isLocale(locale) || locale !== expected) notFound();
  return locale;
};

export async function careersMetadata(props: IndexProps, expected: Locale): Promise<Metadata> {
  const locale = await validLocale(props.params, expected), t = textsOf(locale);
  const { page } = await props.searchParams;
  return { title: t.title, description: t.introduction,
    alternates: { canonical: careersPath(locale), languages: { fr: careersPath("fr"), en: careersPath("en"), "x-default": careersPath("fr") } },
    openGraph: openGraph(locale, careersPath(locale), ["fr", "en"]),
    ...(page && page !== "1" ? { robots: { index: false, follow: true } } : {}) };
}

export async function CareersPage(props: IndexProps, expected: Locale) {
  const locale = await validLocale(props.params, expected), t = textsOf(locale);
  const query = await props.searchParams, raw = query.page ?? "1";
  if (typeof raw !== "string" || !/^[1-9][0-9]{0,3}$/.test(raw)) notFound();
  let data: PublicJobPage | null = null;
  let spontaneous = false;
  try {
    const [offers, config] = await Promise.all([publicJobs(locale, Number(raw)), publicCareerConfig()]);
    data = offers;
    spontaneous = config.applications_available && config.spontaneous_enabled;
  } catch { /* An unavailable API is distinct from an empty list. */ }
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.page_size ?? 20)));
  if (data && Number(raw) > pages) redirect(pages === 1 ? careersPath(locale) : `${careersPath(locale)}?page=${pages}`);
  return <SitePage translatedPath={careersPath(other(locale)).replace(`/${other(locale)}`, "")}>
    <article className="careers-page" data-section="light">
      <header className="careers-intro wrap">
        <p className="institutional-eyebrow">DOELYS · {t.title}</p>
        <h1 className="section-title">{t.heading}</h1>
        <p className="careers-lead">{t.introduction}</p>
        <a className="job-back careers-discover" href="#careers-openings">{t.discover} <span aria-hidden="true">↓</span></a>
      </header>
      <section className="careers-reasons wrap" aria-labelledby="careers-why">
        <h2 id="careers-why" className="section-title">{t.whyTitle}</h2>
        <ul>{t.reasons.map((item, index) => <li key={item.title}><span aria-hidden="true">0{index + 1}</span><h3>{item.title}</h3><p>{item.text}</p></li>)}</ul>
      </section>
      <section className="careers-openings wrap" aria-labelledby="careers-openings">
        <h2 id="careers-openings" className="section-title">{t.opportunities}</h2>
        {query.translation === "missing" && <p className="admin-notice" role="status">{t.translationMissing}</p>}
        {!data ? <p className="careers-empty" role="alert">{t.unavailable}</p> : !data.items.length ? <p className="careers-empty">{t.empty}</p>
          : <ul className="job-list">{data.items.map(job => <li key={job.id}><article>
            <div><h3><a href={careersPath(locale, job.slug)}>{job.title}</a></h3>
              <dl className="job-facts">{(["location", "contract", "domain"] as const).map(field => <div key={field}><dt>{t.admin.fields[field]}</dt><dd>{job[field]}</dd></div>)}</dl>
            </div>
            <a className="button" href={careersPath(locale, job.slug)} aria-label={`${t.view} : ${job.title}`}>{t.view} <span aria-hidden="true">↗</span></a>
          </article></li>)}</ul>}
        {pages > 1 && <nav className="inquiry-pagination" aria-label={t.admin.page}>
          {Number(raw) > 1 && <a href={`${careersPath(locale)}?page=${Number(raw) - 1}`}>{t.admin.previous}</a>}
          <span>{t.admin.page} {raw} / {pages}</span>
          {Number(raw) < pages && <a href={`${careersPath(locale)}?page=${Number(raw) + 1}`}>{t.admin.next}</a>}
        </nav>}
      </section>
      {spontaneous && <section className="careers-spontaneous wrap"><h2>{t.spontaneous.title}</h2><p>{t.spontaneous.text}</p><a className="button admin-primary" href={applicationPath(locale)}>{t.spontaneous.button}</a></section>}
    </article>
  </SitePage>;
}

async function loadJob(props: JobProps, expected: Locale) {
  const locale = await validLocale(props.params, expected), { slug } = await props.params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100) notFound();
  try { return { locale, job: await readPublicJob(locale, slug) }; }
  catch (error) { if (error instanceof AdminApiError && error.status === 404) notFound(); throw error; }
}

export async function jobMetadata(props: JobProps, expected: Locale): Promise<Metadata> {
  try {
    const { locale, job } = await loadJob(props, expected);
    const translated = Object.keys(job.translations) as Locale[], canonical = careersPath(locale, job.slug);
    const languages: Record<string, string> = Object.fromEntries(Object.entries(job.translations).map(([lang, slug]) => [lang, careersPath(lang as Locale, slug)]));
    // Without a French version, visitors in other languages are offered the only one published.
    languages["x-default"] = languages.fr ?? canonical;
    return { title: job.title, description: [job.title, job.location, job.contract, job.domain].join(" · "), alternates: { canonical, languages },
      openGraph: openGraph(locale, canonical, translated, { title: job.title }) };
  } catch (error) {
    if (error instanceof AdminApiError && error.status !== 404) return { title: textsOf(expected).title, robots: { index: false, follow: false } };
    throw error;
  }
}

export async function JobPage(props: JobProps, expected: Locale) {
  let result: { locale: Locale; job: PublicJob };
  try { result = await loadJob(props, expected); }
  catch (error) {
    if (!(error instanceof AdminApiError)) throw error;
    return <SitePage><section className="simple-page wrap"><h1>{textsOf(expected).title}</h1><p role="alert">{textsOf(expected).unavailable}</p></section></SitePage>;
  }
  const { locale, job } = result, language = other(locale);
  const destination = job.translations[language] ? careersPath(language, job.translations[language]) : `${careersPath(language)}?translation=missing`;
  // Breadcrumbs only: a JobPosting needs a structured location and contract that offers do not hold yet.
  const trail = breadcrumbs([
    { name: siteName, path: `/${locale}` },
    { name: textsOf(locale).title, path: careersPath(locale) },
    { name: job.title, path: careersPath(locale, job.slug) },
  ]);
  return <SitePage translatedPath={destination.replace(`/${language}`, "")}>
    <StructuredData data={trail} />
    <JobView job={job} locale={locale} texts={textsOf(locale)} applyHref={applicationPath(locale, job.id)} />
  </SitePage>;
}
