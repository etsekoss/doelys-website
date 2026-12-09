"use client";

import type { ReactNode } from "react";
import type { EditorialContent } from "@/content/editorial-fr";
import { editorialDate, privateImageSrc, type EditorialAuthor, type EditorialCategory, type EditorialDraft, type EditorialMedia, type PublicationStatus } from "@/lib/editorial-types";
import type { Locale } from "@/lib/locales";
import { publicationPath } from "@/lib/navigation";

export type Meta = Omit<EditorialDraft, "blocks">;
type Field = keyof Meta;

/** Label, required marker, hint and error of one field, linked to the control for assistive technologies. */
export function FieldRow({ id, label, required, hint, error, texts, children }: {
  id: string; label: string; required?: boolean; hint?: ReactNode; error?: string; texts: EditorialContent; children: ReactNode;
}) {
  return <div className={error ? "admin-field has-error" : "admin-field"}>
    <label htmlFor={id}>{label}{required && <><span aria-hidden="true" className="field-required"> *</span><span className="visually-hidden"> ({texts.panel.required})</span></>}</label>
    {children}
    {hint && <p id={`${id}-hint`} className="admin-hint">{hint}</p>}
    {error && <p id={`${id}-error`} className="field-error">{error}</p>}
  </div>;
}
export const describedBy = (id: string, hint: boolean, error?: string) =>
  [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;

export function SettingsPanel(props: {
  texts: EditorialContent; locale: Locale; language: Locale; meta: Meta; readOnly: boolean; status: PublicationStatus | "missing";
  setField: (name: Field, value: string | null) => void; linked: { slug: boolean; seo: boolean }; relink: (name: "slug" | "seo") => void;
  errors: Record<string, string | undefined>; authors: EditorialAuthor[]; categories: EditorialCategory[]; media: EditorialMedia[];
  publishedSlug: string | null; publishedAt: string | null; redirects: string[]; savedAt: string | null;
  onNewAuthor: () => void; onNewCategory: () => void; onChooseCover: () => void; checklist: ReactNode;
}) {
  const { texts, locale, language, meta, readOnly, setField, errors } = props, p = texts.panel;
  const cover = props.media.find(item => item.id === meta.cover_media_id);
  const counter = (value: string, max: number) => p.characters.replace("{count}", String(value.length)).replace("{max}", String(max));
  const text = (name: Field, label: string, max: number, options: { required?: boolean; hint?: ReactNode; multiline?: boolean } = {}) => {
    const id = `field-${name}`, value = String(meta[name] ?? "");
    const shared = { id, value, maxLength: max, readOnly, "aria-invalid": !!errors[name] || undefined,
      "aria-describedby": describedBy(id, !!options.hint, errors[name]), onChange: (event: { target: { value: string } }) => setField(name, event.target.value) };
    return <FieldRow id={id} label={label} required={options.required} hint={options.hint} error={errors[name]} texts={texts}>
      {options.multiline ? <textarea rows={3} {...shared} /> : <input {...shared} />}
    </FieldRow>;
  };
  const select = (name: "author_id" | "category_id", label: string, options: { id: string; label: string }[], add: () => void, addLabel: string) => {
    const id = `field-${name}`;
    return <FieldRow id={id} label={label} required error={errors[name]} texts={texts}>
      <div className="admin-inline">
        <select id={id} value={meta[name] ?? ""} disabled={readOnly} aria-invalid={!!errors[name] || undefined}
          aria-describedby={describedBy(id, false, errors[name])} onChange={event => setField(name, event.target.value || null)}>
          <option value="">{texts.choose}</option>
          {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
        {!readOnly && <button type="button" className="admin-text-button" onClick={add}>{addLabel}</button>}
      </div>
    </FieldRow>;
  };
  const changedAddress = props.publishedSlug && meta.slug && meta.slug !== props.publishedSlug;
  return <aside className="workspace-panel" aria-label={texts.editor.settings}>
    <section className="workspace-section">
      <h2>{p.status}</h2>
      <p><span className={`status-chip status-${props.status}`}>{texts.statuses[props.status]}</span></p>
      <dl className="workspace-facts">
        {props.publishedAt && <><dt>{p.publishedOn}</dt><dd><time dateTime={props.publishedAt}>{editorialDate(locale, props.publishedAt)}</time></dd></>}
        {props.publishedSlug && <><dt>{p.publicAddress}</dt><dd><a href={publicationPath(language, props.publishedSlug)}>{publicationPath(language, props.publishedSlug)}</a></dd></>}
        {props.savedAt && <><dt>{p.lastSaved}</dt><dd>{props.savedAt}</dd></>}
      </dl>
      {props.checklist}
    </section>
    <section className="workspace-section">
      <h2>{texts.slug}</h2>
      {text("slug", texts.slug, 100, { required: true, hint: <>
        {props.linked.slug ? p.slugLinked : p.slugHelp}
        {!props.linked.slug && !readOnly && <> <button type="button" className="admin-text-button" onClick={() => props.relink("slug")}>{p.regenerate}</button></>}
      </> })}
      {changedAddress && <p className="workspace-warning">{p.slugPublished}</p>}
      {props.redirects.length > 0 && <><h3>{p.redirects}</h3><ul className="workspace-redirects">{props.redirects.map(slug => <li key={slug}><code>{slug}</code></li>)}</ul></>}
    </section>
    <section className="workspace-section">
      {select("author_id", texts.author, props.authors.map(author => ({ id: author.id, label: `${author.name} · ${author.kind === "organization" ? p.organization : p.person}` })), props.onNewAuthor, p.newAuthor)}
      {select("category_id", texts.category, props.categories.map(category => ({ id: category.id,
        label: language === "fr" ? category.name_fr : category.name_en || `${category.name_fr} (${texts.missingTranslation})` })), props.onNewCategory, p.newCategory)}
    </section>
    <section className="workspace-section">
      <h2 id="cover-title">{texts.cover}<span aria-hidden="true" className="field-required"> *</span><span className="visually-hidden"> ({p.required})</span></h2>
      <div id="field-cover_media_id" tabIndex={-1} className={errors.cover_media_id ? "workspace-cover has-error" : "workspace-cover"}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private image served by an authenticated route */}
        {cover ? <img src={privateImageSrc(locale, cover.id)} alt="" width={cover.width} height={cover.height} /> : <p className="admin-hint">{p.noCover}</p>}
      </div>
      {errors.cover_media_id && <p className="field-error">{errors.cover_media_id}</p>}
      {!readOnly && <div className="admin-inline">
        <button type="button" className="admin-text-button" onClick={props.onChooseCover} aria-describedby="cover-title">{cover ? p.coverReplace : p.coverChoose}</button>
        {cover && <button type="button" className="admin-text-button" onClick={() => setField("cover_media_id", null)} aria-describedby="cover-title">{p.coverRemove}</button>}
      </div>}
      {text("cover_alt", texts.coverAlt, 300, { required: true })}
    </section>
    <section className="workspace-section">
      <h2>{p.seo}</h2>
      {text("seo_title", texts.seoTitle, 120, { hint: <>{props.linked.seo ? `${p.seoLinked} ` : ""}{counter(meta.seo_title, 120)}</> })}
      {text("seo_description", texts.seoDescription, 320, { multiline: true, hint: counter(meta.seo_description, 320) })}
      {!props.linked.seo && !readOnly && <button type="button" className="admin-text-button" onClick={() => props.relink("seo")}>{p.regenerate}</button>}
    </section>
  </aside>;
}
