import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getContent } from "@/content";
import { recruitmentFr } from "@/content/recruitment-fr";
import { recruitmentEn } from "@/content/recruitment-en";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { careersRequest, getCareersSession } from "@/lib/careers-api";
import { editorialId } from "@/lib/editorial-types";
import { applicationStatuses, applicationDate, type ApplicationPage, type ApplicationDetail, type ApplicationStatus } from "@/lib/recruitment-types";
import { ApplicationFollowUp } from "./application-follow-up";
import { ApplicationStatusBadge } from "./application-status";
import { AdminIcon } from "../shell/admin-icon";
import { AdminCount, AdminEmpty, AdminPageHeader, AdminPagination, AdminTable } from "../ui";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";

export async function recruitmentMetadata(): Promise<Metadata> { const { locale } = await getContent(); return { title:(locale === "fr" ? recruitmentFr:recruitmentEn).title }; }
export async function ApplicationError({status}:{status?:number}) {
  const {locale}=await getContent(), t=locale === "fr" ? recruitmentFr:recruitmentEn;
  return <section className="admin-state" role="alert"><h1>{status===404 ? t.notFound:t.title}</h1><p>{status===403 ? t.denied:status===404 ? t.notFoundText:t.unavailable}</p><a className="admin-text-button" href={`/${locale}/admin`}>{t.back}</a></section>;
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
  const ui=(locale === "fr" ? adminFr:adminEn).ui;
  return <>
    <AdminPageHeader title={t.title} lead={t.description} />
    {params.notice === "erased" && <p className="admin-notice" role="status">{t.erased}</p>}
    <form className="admin-toolbar" method="get" action={base} aria-label={t.filters}>
      <div className="admin-field admin-toolbar-search"><label htmlFor="application-q">{t.search}</label>
        <span className="admin-search"><AdminIcon name="search" /><input id="application-q" name="q" type="search" maxLength={180} defaultValue={filters.get("q")??""}/></span></div>
      <div className="admin-field"><label htmlFor="filter-application-status">{t.status}</label><select id="filter-application-status" name="status" defaultValue={filters.get("status")??""}><option value="">{t.all}</option>{applicationStatuses.map(value=><option key={value} value={value}>{t.statuses[value]}</option>)}</select></div>
      <div className="admin-field"><label htmlFor="application-offer">{t.offer}</label><select id="application-offer" name="offer_id" defaultValue={filters.get("offer_id")??""}><option value="">{t.allOffers}</option>{result.offers.map(offer=><option key={offer.id} value={offer.id}>{offer.title}</option>)}</select></div>
      <div className="admin-field"><label htmlFor="application-kind">{t.kind}</label><select id="application-kind" name="kind" defaultValue={filters.get("kind")??""}><option value="">{t.allKinds}</option>{(["offer","spontaneous"] as const).map(value=><option key={value} value={value}>{t.kinds[value]}</option>)}</select></div>
      <div className="admin-toolbar-actions"><button className="button admin-secondary" type="submit">{t.apply}</button><a className="admin-text-button" href={base}>{t.reset}</a></div>
    </form>
    <section className="application-counts" aria-label={t.counts} aria-describedby="application-count-hint"><dl className="newsletter-counts">{applicationStatuses.map(status=><div key={status} data-status={status}><dt><ApplicationStatusBadge status={status} label={t.statuses[status]}/></dt><dd>{result.counts[status]}</dd></div>)}</dl><p id="application-count-hint" className="admin-hint">{t.countHint}</p></section>
    <AdminCount>{t.total} : {result.total}</AdminCount>
    {result.items.length ? <AdminTable label={t.title}>
      <thead><tr>
        <th scope="col">{t.candidate}</th><th scope="col">{t.target}</th><th scope="col">{t.status}</th>
        <th scope="col">{t.date}</th><th scope="col"><span className="visually-hidden">{ui.actions}</span></th>
      </tr></thead>
      <tbody>{result.items.map(row=><tr key={row.id}>
        <td><div className="admin-cell-main"><a className="admin-cell-title" href={`${base}/${row.id}`}>{row.first_name} {row.last_name}</a><span className="admin-cell-sub">{row.email}</span></div></td>
        <td><div className="admin-cell-main"><span>{row.kind === "spontaneous" ? t.spontaneous:row.offer_title}</span><span className="admin-cell-sub">{t.kinds[row.kind]}</span></div></td>
        <td><ApplicationStatusBadge status={row.status} label={t.statuses[row.status]}/></td>
        <td className="admin-cell-muted"><time dateTime={row.created_at}>{applicationDate(locale,row.created_at)}</time></td>
        <td className="admin-col-actions"><a className="admin-open" href={`${base}/${row.id}`} aria-label={`${t.view} : ${row.first_name} ${row.last_name}`}><AdminIcon name="arrowRight" /></a></td>
      </tr>)}</tbody>
    </AdminTable> : <AdminEmpty icon="candidates" title={t.empty} text={t.emptyText} />}
    <AdminPagination label={t.page} position={`${t.page} ${result.page} / ${pages}`}
      previous={result.page>1 ? { href: href(result.page-1), label: t.previous } : undefined}
      next={result.page<pages ? { href: href(result.page+1), label: t.next } : undefined} />
  </>;
}

export async function ApplicationProfile({params}: {params:Promise<{id:string}>}) {
  const {locale}=await getContent(), {id}=await params, t=locale === "fr" ? recruitmentFr:recruitmentEn;
  let session, data:ApplicationDetail;
  try { session=await getCareersSession(); if(session) { if(!editorialId(id)) throw new AdminApiError(404); data=await careersRequest<ApplicationDetail>(`/applications/${id}`); } }
  catch(error) { if(error instanceof AdminApiError && error.status===401) redirect(`/${locale}/admin/login`); if(error instanceof AdminApiError && error.status===404) notFound(); return <ApplicationError status={error instanceof AdminApiError ? error.status:undefined}/>; }
  if(!session) redirect(`/${locale}/admin/login`);
  const row=data!, csrf=(await cookies()).get(adminCookiePolicy().csrf)?.value??"";
  const safeLink=(value:string)=>/^https?:\/\//i.test(value) ? value:undefined;
  return <>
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
  </>;
}
