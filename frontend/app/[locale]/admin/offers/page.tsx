import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { careersFr } from "@/content/careers-fr";
import { careersEn } from "@/content/careers-en";
import { AdminWorkspace } from "@/components/admin/workspace";
import { CareerError } from "@/components/admin/careers/error";
import { CreateOffer } from "@/components/admin/careers/create-offer";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { careersRequest, getCareersSession } from "@/lib/careers-api";
import { offerStatuses, type JobPage, type OfferStatus, type CareerConfig } from "@/lib/careers-types";
import { isLocale } from "@/lib/locales";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? careersFr : careersEn).admin.title };
}

export default async function OffersPage({ searchParams }: PageProps<"/[locale]/admin/offers">) {
  const { locale } = await getContent(), texts = locale === "fr" ? careersFr : careersEn, t = texts.admin;
  const params = await searchParams, base = `/${locale}/admin/offers`;
  let session, data: JobPage, settings: CareerConfig;
  const filters = new URLSearchParams();
  try {
    session = await getCareersSession();
    if (session) {
      for (const name of ["q", "status", "locale", "domain", "contract", "page"] as const) {
        const value = params[name];
        if (value !== undefined && (typeof value !== "string" || value.length > 180)) throw new AdminApiError(422);
        if (typeof value === "string" && value.trim()) filters.set(name, value.trim());
      }
      const page = filters.get("page") ?? "1", status = filters.get("status"), language = filters.get("locale");
      if (!/^[1-9][0-9]{0,3}$/.test(page) || (status && !offerStatuses.includes(status as OfferStatus)) || (language && !isLocale(language))) throw new AdminApiError(422);
      [data, settings] = await Promise.all([careersRequest<JobPage>(`/offers?${filters}`), careersRequest<CareerConfig>("/settings")]);
    }
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`);
    return <CareerError status={error instanceof AdminApiError ? error.status : undefined} locale={locale} texts={texts} />;
  }
  if (!session) redirect(`/${locale}/admin/login`);
  const result = data!, config = settings!, csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  const pages = Math.max(1, Math.ceil(result.total / result.page_size));
  const href = (page: number) => { const query = new URLSearchParams(filters); query.set("page", String(page)); return `${base}?${query}`; };
  if (result.page > pages) redirect(href(pages));
  return <AdminWorkspace locale={locale} session={session} active="offers">
    <header className="admin-heading admin-heading-actions"><div><p className="admin-eyebrow">{t.group}</p><h1 className="section-title">{t.title}</h1><p className="admin-hint">{t.description}</p></div><CreateOffer locale={locale} csrf={csrf} texts={t} /></header>
    {params.notice === "deleted" && <p className="admin-notice" role="status">{t.deleted}</p>}
    <form className="inquiry-filters job-filters" method="get" action={base} aria-label={t.filters}>
      <div><label htmlFor="offer-q">{t.search}</label><input id="offer-q" type="search" name="q" maxLength={180} defaultValue={filters.get("q") ?? ""} /></div>
      <div><label htmlFor="offer-status">{t.status}</label><select id="offer-status" name="status" defaultValue={filters.get("status") ?? ""}>
        <option value="">{t.allStatuses}</option>{offerStatuses.map(status => <option key={status} value={status}>{t.statuses[status]}</option>)}
      </select></div>
      <div><label htmlFor="offer-locale">{t.language}</label><select id="offer-locale" name="locale" defaultValue={filters.get("locale") ?? ""}>
        <option value="">{t.allLanguages}</option>{(["fr", "en"] as const).map(language => <option key={language} value={language}>{t.languages[language]}</option>)}
      </select></div>
      <div><label htmlFor="offer-domain">{t.fields.domain}</label><input id="offer-domain" name="domain" maxLength={180} defaultValue={filters.get("domain") ?? ""} /></div>
      <div><label htmlFor="offer-contract">{t.fields.contract}</label><input id="offer-contract" name="contract" maxLength={180} defaultValue={filters.get("contract") ?? ""} /></div>
      <div className="job-filter-actions"><button className="button admin-primary" type="submit">{t.apply}</button><a className="admin-text-button" href={base}>{t.reset}</a></div>
    </form>
    <p className="inquiry-count">{t.total} : {result.total}</p>
    {result.items.length ? <ul className="inquiry-list">{result.items.map(offer => {
      const version = offer.versions.find(v => v.locale === (filters.get("locale") ?? locale)) ?? offer.versions[0];
      return <li key={offer.id}><article className="inquiry-row">
        <div className="inquiry-person"><h2><a href={`${base}/${offer.id}?language=${version.locale}`}>{version.title || t.untitled}</a></h2><p>{version.location} · {version.contract} · {version.domain}</p></div>
        <div className="inquiry-meta">{offer.versions.map(v => <p key={v.locale}>{t.languages[v.locale]} : {t.statuses[v.status]}</p>)}</div>
        <span className="status-chip">{t.statuses[version.status]}</span><a className="inquiry-open" href={`${base}/${offer.id}?language=${version.locale}`} aria-label={`${t.open} : ${version.title || t.untitled}`}>→</a>
      </article></li>;
    })}</ul> : <section className="admin-panel"><h2>{t.empty}</h2><p>{t.emptyText}</p></section>}
    <nav className="inquiry-pagination" aria-label={t.page}>
      {result.page > 1 && <a href={href(result.page - 1)}>{t.previous}</a>}<span>{t.page} {result.page} / {pages}</span>{result.page < pages && <a href={href(result.page + 1)}>{t.next}</a>}
    </nav>
    <section className="admin-panel job-settings" aria-labelledby="spontaneous-setting"><h2 id="spontaneous-setting">{t.settings}</h2>
      <label><input type="checkbox" disabled checked={config.spontaneous_enabled && config.applications_available} readOnly aria-describedby="spontaneous-hint" />{t.settingsLabel}</label>
      <p className="admin-hint" id="spontaneous-hint">{t.settingsHint}</p>
    </section>
  </AdminWorkspace>;
}
