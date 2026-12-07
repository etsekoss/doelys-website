import type { CareersContent } from "@/content/careers-fr";
import { editorialFr } from "@/content/editorial-fr";
import { editorialEn } from "@/content/editorial-en";
import { ArticleBlocks } from "@/components/editorial/article-blocks";
import { careersPath, jobSections, type PublicJob } from "@/lib/careers-types";
import type { Locale } from "@/lib/locales";

/** Shared by the private preview and public opening; no application action exists in lot 5.1. */
export function JobView({ job, locale, texts, back }: { job: PublicJob; locale: Locale; texts: CareersContent; back?: string }) {
  return <article className="simple-page job-page" data-section="light" lang={job.locale}>
    <div className="wrap">
      <a className="job-back" href={back ?? careersPath(locale)}>← {back ? texts.admin.back : texts.back}</a>
      <header className="job-heading">
        <p className="institutional-eyebrow">DOELYS</p>
        <h1 className="section-title">{job.title || texts.admin.untitled}</h1>
        <dl className="job-facts">{(["location", "contract", "domain"] as const).map(field => <div key={field}>
          <dt>{texts.admin.fields[field]}</dt><dd>{job[field] || "—"}</dd>
        </div>)}</dl>
      </header>
      <div className="job-description" lang={job.locale}>{jobSections.map(field => <section key={field} aria-label={texts.admin.fields[field]}>
        <h2>{texts.admin.fields[field]}</h2>
        <ArticleBlocks blocks={job[field]} images={[]} imageSrc={() => ""} texts={locale === "fr" ? editorialFr : editorialEn} />
      </section>)}</div>
    </div>
  </article>;
}
