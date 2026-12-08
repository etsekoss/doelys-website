import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getContent } from "@/content";
import { recruitmentFr } from "@/content/recruitment-fr";
import { recruitmentEn } from "@/content/recruitment-en";
import { AdminWorkspace } from "@/components/admin/workspace";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { careersRequest, getCareersSession } from "@/lib/careers-api";
import { editorialId } from "@/lib/editorial-types";
import { applicationStatuses, applicationDate, type ApplicationPage, type ApplicationDetail, type ApplicationStatus } from "@/lib/recruitment-types";
import { ApplicationFollowUp } from "./application-follow-up";
import { ApplicationStatusBadge } from "./application-status";

export async function recruitmentMetadata(): Promise<Metadata> { const { locale } = await getContent(); return { title:(locale === "fr" ? recruitmentFr:recruitmentEn).title }; }
export async function ApplicationError({status}:{status?:number}) {
  const {locale}=await getContent(), t=locale === "fr" ? recruitmentFr:recruitmentEn;
  return <section className="admin-panel" role="alert"><h1>{status===404 ? t.notFound:t.title}</h1><p>{status===403 ? t.denied:status===404 ? t.notFoundText:t.unavailable}</p><a className="admin-text-button" href={`/${locale}/admin`}>{t.back}</a></section>;
}
export async function ApplicationsList({searchParams}: {searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const {locale}=await getContent(), t=locale === "fr" ? recruitmentFr:recruitmentEn, params=await searchParams, base=`/${locale}/admin/applications`;
  let session, data:ApplicationPage;
  const filters=new URLSearchParams();
  try {
    session=await getCareersSession();
    if(session) {
      for(const field of ["q","status","offer_id","kind","page"]) {
        const value=params[field]; if(value !== undefined && (typeof value !== "string" || value.length>180)) throw new AdminApiError(422);
        if(typeof value === "string" && value.trim()) filters.set(field,value.trim());
      }
      const status=filters.get("status"), offer=filters.get("offer_id"), kind=filters.get("kind"), page=filters.get("page")??"1";
      if((status && !applicationStatuses.includes(status as ApplicationStatus)) || (offer && !editorialId(offer)) || (kind && !["offer","spontaneous"].includes(kind)) || !/^[1-9][0-9]{0,3}$/.test(page)) throw new AdminApiError(422);
      data=await careersRequest<ApplicationPage>(`/applications?${filters}`);
    }
  } catch(error) { if(error instanceof AdminApiError && error.status===401) redirect(`/${locale}/admin/login`); return <ApplicationError status={error instanceof AdminApiError ? error.status:undefined} />; }
  if(!session) redirect(`/${locale}/admin/login`);
  const result=data!, pages=Math.max(1,Math.ceil(result.total/result.page_size));
  const href=(page:number)=>{const query=new URLSearchParams(filters); query.set("page",String(page)); return `${base}?${query}`;};
  if(result.page>pages) redirect(href(pages));
  return <AdminWorkspace locale={locale} session={session} active="applications">
    <header className="admin-heading"><h1 className="section-title">{t.title}</h1><p className="admin-hint">{t.description}</p></header>
    {params.notice === "erased" && <p className="admin-notice" role="status">{t.erased}</p>}
    <form className="inquiry-filters job-filters application-filters" method="get" action={base} aria-label={t.filters}>
      <div><label htmlFor="application-q">{t.search}</label><input id="application-q" name="q" type="search" maxLength={180} defaultValue={filters.get("q")??""}/></div>
      <div><label htmlFor="filter-application-status">{t.status}</label><select id="filter-application-status" name="status" defaultValue={filters.get("status")??""}><option value="">{t.all}</option>{applicationStatuses.map(value=><option key={value} value={value}>{t.statuses[value]}</option>)}</select></div>
      <div><label htmlFor="application-offer">{t.offer}</label><select id="application-offer" name="offer_id" defaultValue={filters.get("offer_id")??""}><option value="">{t.allOffers}</option>{result.offers.map(offer=><option key={offer.id} value={offer.id}>{offer.title}</option>)}</select></div>
      <div><label htmlFor="application-kind">{t.kind}</label><select id="application-kind" name="kind" defaultValue={filters.get("kind")??""}><option value="">{t.allKinds}</option>{(["offer","spontaneous"] as const).map(value=><option key={value} value={value}>{t.kinds[value]}</option>)}</select></div>
      <div className="job-filter-actions"><button className="button admin-primary" type="submit">{t.apply}</button><a className="admin-text-button" href={base}>{t.reset}</a></div>
    </form>
    <section className="application-counts" aria-label={t.counts} aria-describedby="application-count-hint"><dl className="newsletter-counts">{applicationStatuses.map(status=><div key={status} data-status={status}><dt><ApplicationStatusBadge status={status} label={t.statuses[status]}/></dt><dd>{result.counts[status]}</dd></div>)}</dl><p id="application-count-hint" className="admin-hint">{t.countHint}</p></section>
    <p className="inquiry-count">{t.total} : {result.total}</p>
    {result.items.length ? <ul className="inquiry-list">{result.items.map(row=><li key={row.id}><article className="inquiry-row application-row">
      <div className="inquiry-person"><h2><a href={`${base}/${row.id}`}>{row.first_name} {row.last_name}</a></h2><p>{row.email}</p></div>
      <div className="application-row-target"><p className="application-offer-title">{row.kind === "spontaneous" ? t.spontaneous:row.offer_title}</p><p>{t.kinds[row.kind]}</p></div>
      <div className="application-row-meta"><ApplicationStatusBadge status={row.status} label={t.statuses[row.status]}/><p><span className="visually-hidden">{t.date} : </span><time dateTime={row.created_at}>{applicationDate(locale,row.created_at)}</time></p></div>
      <a className="admin-text-button application-open" href={`${base}/${row.id}`} aria-label={`${t.view} : ${row.first_name} ${row.last_name}`}>{t.view}</a>
    </article></li>)}</ul> : <section className="admin-panel"><h2>{t.empty}</h2><p>{t.emptyText}</p></section>}
    <nav className="inquiry-pagination" aria-label={t.page}>{result.page>1 && <a href={href(result.page-1)}>{t.previous}</a>}<span>{t.page} {result.page} / {pages}</span>{result.page<pages && <a href={href(result.page+1)}>{t.next}</a>}</nav>
  </AdminWorkspace>;
}

export async function ApplicationProfile({params}: {params:Promise<{id:string}>}) {
  const {locale}=await getContent(), {id}=await params, t=locale === "fr" ? recruitmentFr:recruitmentEn;
  let session, data:ApplicationDetail;
  try { session=await getCareersSession(); if(session) { if(!editorialId(id)) throw new AdminApiError(404); data=await careersRequest<ApplicationDetail>(`/applications/${id}`); } }
  catch(error) { if(error instanceof AdminApiError && error.status===401) redirect(`/${locale}/admin/login`); if(error instanceof AdminApiError && error.status===404) notFound(); return <ApplicationError status={error instanceof AdminApiError ? error.status:undefined}/>; }
  if(!session) redirect(`/${locale}/admin/login`);
  const row=data!, csrf=(await cookies()).get(adminCookiePolicy().csrf)?.value??"";
  const safeLink=(value:string)=>/^https?:\/\//i.test(value) ? value:undefined;
  return <AdminWorkspace locale={locale} session={session} active="applications">
    <a className="admin-text-button" href={`/${locale}/admin/applications`}>← {t.back}</a>
    <ApplicationFollowUp initial={row} csrf={csrf} locale={locale} texts={t} canErase={session.user.permissions.includes("application_deletion")}>
    <div className="application-profile-grid">
      <section className="admin-panel"><h2>{t.identity}</h2><dl className="admin-details">
        <div><dt>{t.email}</dt><dd>{row.email}</dd></div><div><dt>{t.phone}</dt><dd>{row.phone||t.absent}</dd></div>
        <div><dt>{t.date}</dt><dd><time dateTime={row.created_at}>{applicationDate(locale,row.created_at)}</time></dd></div><div><dt>{t.language}</dt><dd>{t.languages[row.locale]}</dd></div>
        <div><dt>{t.target}</dt><dd>{row.kind === "spontaneous" ? t.spontaneous:row.offer_title}</dd></div>{row.desired_role && <div><dt>{t.desired}</dt><dd>{row.desired_role}</dd></div>}
        <div><dt>{t.privacy}</dt><dd>{applicationDate(locale,row.privacy_acknowledged_at)} · {row.privacy_version}</dd></div>
      </dl>{row.document_state === "clean" && <a className="button admin-secondary application-cv-link" href={`/${locale}/admin/offers/documents/${row.id}`}>{t.download}</a>}</section>
      <section className="admin-panel"><h2>{t.letter}</h2><p className="application-text">{row.cover_letter||t.absent}</p><h2>{t.links}</h2><dl className="admin-details">
        {(["linkedin","portfolio"] as const).map(field=><div key={field}><dt>{t[field]}</dt><dd>{row[field] && safeLink(row[field]) ? <a href={row[field]} rel="noopener noreferrer" target="_blank">{row[field]}</a>:t.absent}</dd></div>)}
      </dl></section>
    </div>
    </ApplicationFollowUp>
  </AdminWorkspace>;
}
