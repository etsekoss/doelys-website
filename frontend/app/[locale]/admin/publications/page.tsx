import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { editorialFr } from "@/content/editorial-fr";
import { editorialEn } from "@/content/editorial-en";
import { AdminWorkspace } from "@/components/admin/workspace";
import { EditorialForm } from "@/components/admin/editorial-form";
import { EditorialError, EditorialHidden, EditorialNotice } from "@/components/admin/editorial-status";
import { adminCookiePolicy, AdminApiError } from "@/lib/admin-api";
import { editorialRequest, getEditorialSession } from "@/lib/editorial-api";
import { editorialDate, editorialId, type EditorialCategory, type PublicationPage, type PublicationStatus } from "@/lib/editorial-types";
import { isLocale, locales } from "@/lib/locales";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? editorialFr : editorialEn).title };
}

const statuses: PublicationStatus[] = ["draft", "published", "changed", "archived"];
const one = (value: string | string[] | undefined) => typeof value === "string" ? value : "";

export default async function PublicationsAdmin({ searchParams }: PageProps<"/[locale]/admin/publications">) {
  const { locale } = await getContent(), params = await searchParams;
  const texts = locale === "fr" ? editorialFr : editorialEn, l = texts.list;
  // Only known filter values reach the API.
  const filters = {
    q: one(params.q).trim().slice(0, 120),
    status: statuses.find(status => status === one(params.status)) ?? "",
    category: editorialId(one(params.category)) ? one(params.category) : "",
    locale: isLocale(one(params.locale)) ? one(params.locale) : "",
  };
  const page = /^[1-9][0-9]{0,5}$/.test(one(params.page)) ? one(params.page) : "1";
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  let session, result: PublicationPage, categories: EditorialCategory[];
  try {
    session = await getEditorialSession();
    if (session) [result, categories] = await Promise.all([
      editorialRequest<PublicationPage>(`/publications?${query}&page=${page}`), editorialRequest<EditorialCategory[]>("/categories"),
    ]);
  } catch (error) { if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`); return <EditorialError status={error instanceof AdminApiError ? error.status : undefined} locale={locale} texts={texts} />; }
  if (!session) redirect(`/${locale}/admin/login`);
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "";
  const data = result!, names = new Map(categories!.map(category => [category.id, locale === "fr" ? category.name_fr : category.name_en || category.name_fr]));
  const action = `/${locale}/admin/editorial/actions`, here = `/${locale}/admin/publications${query.size ? `?${query}` : ""}`;
  const filtered = Object.values(filters).some(Boolean);
  // Permanent deletion is reserved to administrators; editors archive and restore.
  const canDelete = session.user.permissions.includes("publication_deletion");
  const pageHref = (number: number) => `?${new URLSearchParams([...query, ["page", String(number)]])}`;
  return <AdminWorkspace locale={locale} session={session} active="publications">
    <div className="admin-heading"><h1 className="section-title">{texts.title}</h1>
      <EditorialForm action={action} texts={texts}>
        <EditorialHidden action="create" csrf={csrf} language={locale} /><button className="button admin-primary" type="submit">{texts.create}</button>
      </EditorialForm>
    </div>
    <EditorialNotice notice={params.notice} texts={texts} />
    <form className="admin-filters" method="get" role="search" aria-label={texts.filters}>
      <div className="admin-field admin-filter-search"><label htmlFor="filter-q">{l.search}</label><input id="filter-q" name="q" type="search" defaultValue={filters.q} maxLength={120} /></div>
      <div className="admin-field"><label htmlFor="filter-status">{l.status}</label>
        <select id="filter-status" name="status" defaultValue={filters.status}><option value="">{l.allStatuses}</option>
          {statuses.map(status => <option key={status} value={status}>{texts.statuses[status]}</option>)}</select></div>
      <div className="admin-field"><label htmlFor="filter-category">{texts.category}</label>
        <select id="filter-category" name="category" defaultValue={filters.category}><option value="">{texts.allCategories}</option>
          {categories!.map(category => <option key={category.id} value={category.id}>{names.get(category.id)}</option>)}</select></div>
      <div className="admin-field"><label htmlFor="filter-locale">{l.language}</label>
        <select id="filter-locale" name="locale" defaultValue={filters.locale}><option value="">{l.allLanguages}</option>
          {locales.map(value => <option key={value} value={value}>{value === "fr" ? texts.french : texts.english}</option>)}</select></div>
      <div className="admin-filter-actions"><button className="button admin-secondary" type="submit">{texts.apply}</button>
        {filtered && <a className="admin-text-button" href={`/${locale}/admin/publications`}>{texts.clear}</a>}</div>
    </form>
    <p className="admin-count" role="status">{data.total === 1 ? l.count.one : l.count.other.replace("{count}", String(data.total))}</p>
    {data.items.length ? <ul className="editorial-admin-list">{data.items.map(item => {
      const current = item.translations.find(version => version.locale === locale) ?? item.translations[0];
      const updated = item.translations.map(version => version.updated_at).sort().at(-1);
      const category = current?.category_id ? names.get(current.category_id) : null;
      return <li key={item.id} className="editorial-admin-item">
        <div className="editorial-admin-main">
          <a className="editorial-admin-title" href={`/${locale}/admin/publications/${item.id}?language=${current?.locale ?? locale}`}>{current?.title || texts.untitled}</a>
          <p className="editorial-admin-meta">
            {category && <span>{category}</span>}
            {updated && <span>{l.updated} <time dateTime={updated}>{editorialDate(locale, updated)}</time></span>}
            {item.translations.some(version => version.featured) && <span className="status-chip status-featured">{l.featured}</span>}
          </p>
        </div>
        <ul className="editorial-admin-languages" aria-label={l.languages}>{locales.map(value => {
          const version = item.translations.find(entry => entry.locale === value);
          const status = item.archived_at ? "archived" : version?.status ?? "missing";
          return <li key={value}><a href={`/${locale}/admin/publications/${item.id}?language=${value}`}>
            <span className="editorial-admin-locale">{value.toUpperCase()}</span> <span className={`status-chip status-${status}`}>{texts.statuses[status]}</span></a></li>;
        })}</ul>
        <div className="editorial-admin-actions">
          {item.archived_at ? <>
            <EditorialForm action={action} texts={texts}><EditorialHidden action="restore" csrf={csrf} id={item.id} />
              <input type="hidden" name="back" value={here} /><button className="admin-text-button" type="submit">{texts.manage.restore}</button></EditorialForm>
            {canDelete && <details className="editorial-admin-delete"><summary>{texts.manage.remove}</summary>
              <EditorialForm action={action} texts={texts}><EditorialHidden action="delete" csrf={csrf} id={item.id} /><input type="hidden" name="back" value={here} />
                <p>{texts.manage.removeSummary.replace("{languages}", String(item.translations.length)).replace("{redirects}", String(item.redirects))}</p>
                <label className="editorial-check"><input type="checkbox" name="confirmed" required />{texts.manage.removeConfirm}</label>
                <button className="button admin-danger" type="submit">{texts.manage.remove}</button>
              </EditorialForm>
            </details>}
          </> : <details className="editorial-admin-delete"><summary>{texts.manage.archive}</summary>
            <EditorialForm action={action} texts={texts}><EditorialHidden action="archive" csrf={csrf} id={item.id} /><input type="hidden" name="back" value={here} />
              <p>{texts.manage.archiveConfirm}</p><button className="button admin-secondary" type="submit">{texts.manage.archive}</button></EditorialForm>
          </details>}
        </div>
      </li>;
    })}</ul> : <p className="admin-notice">{filtered ? l.noMatch : texts.emptyAdmin}</p>}
    {data.total > data.page_size && <nav className="inquiry-pagination" aria-label={texts.page}>
      {data.page > 1 && <a href={pageHref(data.page - 1)}>{texts.previous}</a>}<span>{texts.page} {data.page}</span>
      {data.page * data.page_size < data.total && <a href={pageHref(data.page + 1)}>{texts.next}</a>}
    </nav>}
  </AdminWorkspace>;
}
