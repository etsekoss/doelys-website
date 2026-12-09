import type { CareersContent } from "@/content/careers-fr";
import { editorialFr } from "@/content/editorial-fr";
import { editorialEn } from "@/content/editorial-en";
import { ArticleBlocks } from "@/components/editorial/article-blocks";
import { careersPath, jobSections, type PublicJob } from "@/lib/careers-types";
import type { Locale } from "@/lib/locales";
import { applicationsFr } from "@/content/applications-fr";
import { applicationsEn } from "@/content/applications-en";

/** Private previews omit the application action; only open published pages receive it. */
export function JobView({ job, locale, texts, back, applyHref }: { job: PublicJob; locale: Locale; texts: CareersContent; back?: string; applyHref?: string }) {
  return <article className="simple-page job-page" data-section="light" lang={job.locale}>
    <div className="wrap">
      <a className="job-back" href={back ?? careersPath(locale)}><span aria-hidden="true">←</span> {back ? texts.admin.back : texts.back}</a>
      <header className="job-heading">
        <p className="institutional-eyebrow">DOELYS</p>
        <h1 className="section-title">{job.title || texts.admin.untitled}</h1>
        <dl className="job-facts">{(["location", "contract", "domain"] as const).map(field => <div key={field}>
          <dt>{texts.admin.fields[field]}</dt><dd>{job[field] || "—"}</dd>
        </div>)}</dl>
        {applyHref && <a className="button admin-primary job-apply" href={applyHref}>{(locale === "fr" ? applicationsFr : applicationsEn).apply}</a>}
      </header>
      <div className="job-description" lang={job.locale}>{jobSections.map(field => <section key={field} aria-label={texts.admin.fields[field]}>
        <h2>{texts.admin.fields[field]}</h2>
        <ArticleBlocks blocks={job[field]} images={[]} imageSrc={() => ""} texts={locale === "fr" ? editorialFr : editorialEn} />
      </section>)}</div>
      {applyHref && <div className="job-apply-footer"><a className="button admin-primary" href={applyHref}>{(locale === "fr" ? applicationsFr : applicationsEn).apply}</a></div>}
    </div>
  </article>;
}
