import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { careersFr } from "@/content/careers-fr";
import { careersEn } from "@/content/careers-en";
import { CareerError } from "@/components/admin/careers/error";
import { CreateOffer } from "@/components/admin/careers/create-offer";
import { AdminIcon } from "@/components/admin/shell/admin-icon";
import { AdminButtonLabel, AdminCount, AdminEmpty, AdminPageHeader, AdminPagination, AdminTable } from "@/components/admin/ui";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { careersRequest, getCareersSession } from "@/lib/careers-api";
import { offerStatuses, type JobPage, type OfferStatus, type CareerConfig } from "@/lib/careers-types";
import { isLocale } from "@/lib/locales";
import { ApplicationSettings } from "@/components/admin/careers/settings";
import { applicationsFr } from "@/content/applications-fr";
import { applicationsEn } from "@/content/applications-en";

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
  const ui = (locale === "fr" ? adminFr : adminEn).ui;
  return <>
    <AdminPageHeader title={t.title} lead={t.description}
      actions={<CreateOffer locale={locale} csrf={csrf} texts={t} label={<AdminButtonLabel icon="plus">{t.create}</AdminButtonLabel>} />} />
    {params.notice === "deleted" && <p className="admin-notice" role="status">{t.deleted}</p>}
    <form className="admin-toolbar" method="get" action={base} aria-label={t.filters}>
      <div className="admin-field admin-toolbar-search"><label htmlFor="offer-q">{t.search}</label>
        <span className="admin-search"><AdminIcon name="search" /><input id="offer-q" type="search" name="q" maxLength={180} defaultValue={filters.get("q") ?? ""} /></span></div>
      <div className="admin-field"><label htmlFor="offer-status">{t.status}</label><select id="offer-status" name="status" defaultValue={filters.get("status") ?? ""}>
        <option value="">{t.allStatuses}</option>{offerStatuses.map(status => <option key={status} value={status}>{t.statuses[status]}</option>)}
      </select></div>
      <div className="admin-field"><label htmlFor="offer-locale">{t.language}</label><select id="offer-locale" name="locale" defaultValue={filters.get("locale") ?? ""}>
        <option value="">{t.allLanguages}</option>{(["fr", "en"] as const).map(language => <option key={language} value={language}>{t.languages[language]}</option>)}
      </select></div>
      <div className="admin-field"><label htmlFor="offer-domain">{t.fields.domain}</label><input id="offer-domain" name="domain" maxLength={180} defaultValue={filters.get("domain") ?? ""} /></div>
      <div className="admin-field"><label htmlFor="offer-contract">{t.fields.contract}</label><input id="offer-contract" name="contract" maxLength={180} defaultValue={filters.get("contract") ?? ""} /></div>
      <div className="admin-toolbar-actions"><button className="button admin-secondary" type="submit">{t.apply}</button><a className="admin-text-button" href={base}>{t.reset}</a></div>
    </form>
    <AdminCount>{t.total} : {result.total}</AdminCount>
    {result.items.length ? <AdminTable label={t.title}>
      <thead><tr>
        <th scope="col">{t.fields.title}</th><th scope="col">{t.fields.contract}</th><th scope="col">{t.fields.domain}</th>
        <th scope="col">{ui.languages}</th><th scope="col"><span className="visually-hidden">{ui.actions}</span></th>
      </tr></thead>
      <tbody>{result.items.map(offer => {
        const version = offer.versions.find(v => v.locale === (filters.get("locale") ?? locale)) ?? offer.versions[0];
        const title = version.title || t.untitled, open = `${base}/${offer.id}?language=${version.locale}`;
        return <tr key={offer.id}>
          <td><div className="admin-cell-main"><a className="admin-cell-title" href={open}>{title}</a>
            {version.location && <span className="admin-cell-sub">{version.location}</span>}</div></td>
          <td className="admin-cell-muted">{version.contract || "—"}</td>
          <td className="admin-cell-muted">{version.domain || "—"}</td>
          <td><ul className="admin-cell-chips" aria-label={ui.languages}>{offer.versions.map(v => <li key={v.locale}>
            <a className="admin-locale-link" href={`${base}/${offer.id}?language=${v.locale}`}>
              <span className="admin-locale-code">{v.locale.toUpperCase()}</span> <span className={`status-chip status-${v.status}`}>{t.statuses[v.status]}</span></a>
          </li>)}</ul></td>
          <td className="admin-col-actions"><a className="admin-open" href={open} aria-label={`${t.open} : ${title}`}><AdminIcon name="arrowRight" /></a></td>
        </tr>;
      })}</tbody>
    </AdminTable> : <AdminEmpty icon="briefcase" title={t.empty} text={t.emptyText} />}
    <AdminPagination label={t.page} position={`${t.page} ${result.page} / ${pages}`}
      previous={result.page > 1 ? { href: href(result.page - 1), label: t.previous } : undefined}
      next={result.page < pages ? { href: href(result.page + 1), label: t.next } : undefined} />
    <ApplicationSettings initial={config} csrf={csrf} locale={locale} texts={t} applications={locale === "fr" ? applicationsFr : applicationsEn} />
  </>;
}
