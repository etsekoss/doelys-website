import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContent } from "@/content";
import { editorialFr } from "@/content/editorial-fr";
import { editorialEn } from "@/content/editorial-en";
import { EditorialForm } from "@/components/admin/editorial-form";
import { EditorialError, EditorialHidden, EditorialNotice } from "@/components/admin/editorial-status";
import { AdminProfileMenu } from "@/components/admin/shell/admin-profile-menu";
import { AdminButtonLabel, AdminEmpty, AdminPageHeader } from "@/components/admin/ui";
import { AdminConfirmAction, AdminRowMenu } from "@/components/admin/ui-client";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { AdminApiError, adminCookiePolicy } from "@/lib/admin-api";
import { editorialRequest, getEditorialSession } from "@/lib/editorial-api";
import { privateImageSrc, type EditorialAuthor, type EditorialCategory, type EditorialMedia } from "@/lib/editorial-types";

export async function generateMetadata({ searchParams }: PageProps<"/[locale]/admin/editorial">): Promise<Metadata> {
  const { locale } = await getContent(), texts = locale === "fr" ? editorialFr : editorialEn;
  return { title: (await searchParams).tab === "media" ? texts.media : texts.catalog };
}

export default async function EditorialCatalog({ searchParams }: PageProps<"/[locale]/admin/editorial">) {
  const { locale } = await getContent(), query = await searchParams, isMedia = query.tab === "media";
  const texts = locale === "fr" ? editorialFr : editorialEn;
  let session, authors: EditorialAuthor[] = [], categories: EditorialCategory[] = [], media: EditorialMedia[] = [];
  try {
    session = await getEditorialSession(isMedia ? "media" : "publications");
    if (session) {
      if (isMedia) media = await editorialRequest("/media");
      else [authors, categories] = await Promise.all([editorialRequest<EditorialAuthor[]>("/authors"), editorialRequest<EditorialCategory[]>("/categories")]);
    }
  } catch (error) { if (error instanceof AdminApiError && error.status === 401) redirect(`/${locale}/admin/login`); return <EditorialError status={error instanceof AdminApiError ? error.status : undefined} texts={texts} locale={locale} />; }
  if (!session) redirect(`/${locale}/admin/login`);
  const csrf = (await cookies()).get(adminCookiePolicy().csrf)?.value ?? "", action = `/${locale}/admin/editorial/actions`;
  const input = (prefix: string, name: string, label: string, value: string, maximum: number) => <div><label htmlFor={`${prefix}-${name}`}>{label}</label><input id={`${prefix}-${name}`} name={name} defaultValue={value} maxLength={maximum} /></div>;
  const authorForm = (author?: EditorialAuthor) => {
    const key = author?.id ?? "new-author";
    return <EditorialForm action={action} texts={texts}><EditorialHidden action="author" csrf={csrf} id={author?.id} revision={author?.revision ?? 0} />
      {input(key, "name", texts.name, author?.name ?? "", 120)}
      <fieldset className="admin-choice"><legend>{texts.panel.kind}</legend>
        {(["person", "organization"] as const).map(kind => <label key={kind}>
          <input type="radio" name="kind" value={kind} defaultChecked={(author?.kind ?? "person") === kind} />{texts.panel[kind]}</label>)}
      </fieldset>
      {input(key, "bio_fr", `${texts.biography} · ${texts.french}`, author?.bio_fr ?? "", 1500)}
      {input(key, "bio_en", `${texts.biography} · ${texts.english}`, author?.bio_en ?? "", 1500)}
      <button className="button admin-primary" type="submit">{author ? texts.saveReference : texts.addAuthor}</button></EditorialForm>;
  };
  const categoryForm = (category?: EditorialCategory) => {
    const key = category?.id ?? "new-category";
    return <EditorialForm action={action} texts={texts}><EditorialHidden action="category" csrf={csrf} id={category?.id} revision={category?.revision ?? 0} />
      {input(key, "name_fr", `${texts.name} · ${texts.french}`, category?.name_fr ?? "", 120)}{input(key, "slug_fr", `${texts.categorySlug} · ${texts.french}`, category?.slug_fr ?? "", 100)}
      {input(key, "name_en", `${texts.name} · ${texts.english}`, category?.name_en ?? "", 120)}{input(key, "slug_en", `${texts.categorySlug} · ${texts.english}`, category?.slug_en ?? "", 100)}
      <button className="button admin-primary" type="submit">{category ? texts.saveReference : texts.addCategory}</button></EditorialForm>;
  };
  const usage = (count: number) => count === 0 ? texts.references.usage.zero : count === 1 ? texts.references.usage.one
    : texts.references.usage.other.replace("{count}", String(count));
  /** Unused authors and categories can be deleted; used ones explain why they cannot. */
  const removal = (kind: "author" | "category", id: string, count: number) => count > 0 ? <p className="admin-hint">{texts.references.inUse}</p>
    : <EditorialForm action={action} texts={texts}><EditorialHidden action={`remove-${kind}`} csrf={csrf} id={id} />
      <label className="editorial-check"><input name="confirmed" type="checkbox" required />{texts.references.removeConfirm}</label>
      <button className="button admin-danger" type="submit">{texts.references.remove}</button></EditorialForm>;
  const ui = (locale === "fr" ? adminFr : adminEn).ui;
  const addButton = (label: string, form: ReactNode) => <AdminProfileMenu className="admin-add"
    summary={<AdminButtonLabel icon="plus">{label}</AdminButtonLabel>}>{form}</AdminProfileMenu>;
  const catalogRow = (key: string, name: string, meta: string, content: ReactNode) => <li key={key}><details>
    <summary><span className="catalog-name">{name}</span> <span className="editorial-usage">{meta}</span></summary>
    <div className="catalog-edit">{content}</div>
  </details></li>;
  return <>
    <AdminPageHeader title={isMedia ? texts.media : texts.catalog} lead={isMedia ? undefined : texts.referencesHint}
      actions={isMedia ? addButton(texts.upload, <EditorialForm action={action} texts={texts} multipart>
        <EditorialHidden action="upload" csrf={csrf} /><label htmlFor="image-label">{texts.imageLabel}</label><input id="image-label" name="label" required maxLength={120} />
        <label htmlFor="image-file">{texts.imageFile}</label><input id="image-file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required aria-describedby="image-hint" />
        <p className="admin-hint" id="image-hint">{texts.mediaHint}</p>
        <button className="button admin-primary" type="submit">{texts.upload}</button>
      </EditorialForm>) : undefined} />
    <EditorialNotice notice={query.notice} texts={texts} />
    {isMedia ? media.length ? <ul className="editorial-media-grid">{media.map(image => <li className="admin-media-card" key={image.id}>
        <div className="admin-media-thumb"><Image src={privateImageSrc(locale, image.id)} alt="" width={image.width} height={image.height} unoptimized /></div>
        <div className="admin-media-body">
          <div className="admin-cell-main"><h2 className="admin-cell-title">{image.label}</h2>
            <p className="admin-cell-sub">{image.width} × {image.height} · {Math.ceil(image.size / 1024)} Ko</p></div>
          <AdminRowMenu label={ui.rowActions.replace("{name}", image.label)}>
            <AdminConfirmAction label={texts.removeMedia} title={texts.removeMedia} danger>
              <EditorialForm action={action} texts={texts}><EditorialHidden action="remove-media" csrf={csrf} id={image.id} />
                <label className="editorial-check"><input name="confirmed" type="checkbox" required />{texts.confirmRemove}</label>
                <div className="admin-dialog-actions"><button className="button admin-danger" type="submit">{texts.removeMedia}</button>
                  <button className="button admin-secondary" type="button" data-dialog-close>{ui.cancel}</button></div>
              </EditorialForm>
            </AdminConfirmAction>
          </AdminRowMenu>
        </div>
      </li>)}</ul> : <AdminEmpty icon="image" title={texts.noMedia} text={texts.mediaHint} />
    : <>
      <section className="admin-panel editorial-catalog" aria-labelledby="catalog-authors">
        <div className="admin-section-header"><h2 id="catalog-authors">{texts.author}</h2>{addButton(texts.addAuthor, authorForm())}</div>
        <ul className="catalog-list">{authors.map(author => catalogRow(author.id, author.name,
          `${author.kind === "organization" ? texts.panel.organization : texts.panel.person} · ${usage(author.usage)}`,
          <>{authorForm(author)}<div className="catalog-removal">{removal("author", author.id, author.usage)}</div></>))}</ul>
      </section>
      <section className="admin-panel editorial-catalog" aria-labelledby="catalog-categories">
        <div className="admin-section-header"><h2 id="catalog-categories">{texts.category}</h2>{addButton(texts.addCategory, categoryForm())}</div>
        <ul className="catalog-list">{categories.map(category => catalogRow(category.id, locale === "fr" ? category.name_fr : category.name_en || category.name_fr,
          usage(category.usage), <>{categoryForm(category)}<div className="catalog-removal">{removal("category", category.id, category.usage)}</div></>))}</ul>
      </section>
    </>}
  </>;
}
